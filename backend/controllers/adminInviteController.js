const crypto = require('crypto');
const User = require('../models/User');
const AdminInvitation = require('../models/AdminInvitation');
const { createNotification } = require('./notificationController');
const { recordSecurityEvent } = require('../utils/securityLog');
const { isAuthorizedAdmin, newSessionKey, hashToken } = require('../utils/auth');
const { passwordProblem } = require('../utils/passwordPolicy');
const { sendLink, deliveryMode, frontendUrl } = require('../utils/linkMail');

const INVITE_HOURS = 48;
const EMAIL_PATTERN = /^\w+([.-]?\w+)*(\+[\w.-]+)?@\w+([.-]?\w+)*(\.\w{2,})+$/;
const ANY_CASE = { locale: 'en', strength: 2 };

const findUserByEmail = (email) => User.findOne({ email }).collation(ANY_CASE);
const openInvitation = (token) => ({ tokenHash: hashToken(token), acceptedAt: null, expiresAt: { $gt: new Date() } });
const INVALID = 'This invitation is invalid, already used or expired';

// The person who sent the invitation must still be an Admin when it is used
const inviterStillAuthorized = async (invitation) => isAuthorizedAdmin(await User.findById(invitation.invitedBy));

// @desc    List admins and pending invitations
// @route   GET /api/admin/admins
// @access  Private/Admin
exports.listAdmins = async (req, res) => {
    try {
        const [admins, invitations] = await Promise.all([
            User.find({ role: 'admin', adminAuthorizedAt: { $ne: null } }).select('name email adminAuthorizedAt').sort('adminAuthorizedAt'),
            AdminInvitation.find({ acceptedAt: null }).populate('invitedBy', 'name').sort('-createdAt')
        ]);
        res.json({ success: true, data: { admins, invitations } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Invite a new admin (sending again replaces the previous link)
// @route   POST /api/admin/invitations
// @access  Private/Admin
exports.inviteAdmin = async (req, res) => {
    try {
        const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
        const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const { currentPassword } = req.body;

        if (!name || name.length > 80) return res.status(400).json({ success: false, message: 'Please enter the new admin\'s name' });
        if (!EMAIL_PATTERN.test(email)) return res.status(400).json({ success: false, message: 'Please enter a valid email address' });

        // Confirm it is really the signed-in admin before creating another one
        const me = await User.findById(req.user.id).select('+password');
        if (typeof currentPassword !== 'string' || !(await me.matchPassword(currentPassword))) {
            return res.status(400).json({ success: false, message: 'Your password is incorrect' });
        }

        if (await findUserByEmail(email)) {
            return res.status(400).json({ success: false, message: 'An account with this email already exists. Use a different email.' });
        }
        if (deliveryMode() === 'unavailable') {
            return res.status(503).json({ success: false, message: 'Email is not set up on the server, so invitations cannot be sent' });
        }

        const token = crypto.randomBytes(32).toString('hex');
        await AdminInvitation.deleteMany({ email, acceptedAt: null });
        const invitation = await AdminInvitation.create({
            name,
            email,
            tokenHash: hashToken(token),
            invitedBy: me._id,
            expiresAt: new Date(Date.now() + INVITE_HOURS * 60 * 60 * 1000)
        });

        let delivery;
        try {
            delivery = await sendLink({
                to: email,
                name,
                subject: 'You have been invited as a MedCare admin',
                intro: `${me.name} invited you to be an administrator of MedCare. Open the link to verify this email address and set your password.`,
                action: 'Accept invitation',
                link: `${frontendUrl()}/accept-invite/${token}`,
                minutes: INVITE_HOURS * 60
            });
        } catch (error) {
            await invitation.deleteOne();
            console.error('Could not send invitation:', error.message);
            return res.status(502).json({ success: false, message: 'The invitation email could not be sent' });
        }

        await recordSecurityEvent(me._id, 'admin_invited', req);
        // The link itself is never returned: only the owner of the email may use it
        res.status(201).json({ success: true, delivery });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Cancel a pending invitation
// @route   DELETE /api/admin/invitations/:id
// @access  Private/Admin
exports.revokeInvitation = async (req, res) => {
    try {
        const removed = await AdminInvitation.findOneAndDelete({ _id: req.params.id, acceptedAt: null });
        if (!removed) return res.status(404).json({ success: false, message: 'Invitation not found' });
        res.json({ success: true });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Check an invitation link before showing the password form
// @route   GET /api/auth/invitations/:token
// @access  Public (needs the emailed token)
exports.getInvitation = async (req, res) => {
    try {
        const invitation = await AdminInvitation.findOne(openInvitation(req.params.token));
        if (!invitation || !(await inviterStillAuthorized(invitation))) {
            return res.status(400).json({ message: INVALID });
        }
        res.json({ success: true, data: { name: invitation.name, email: invitation.email, expiresAt: invitation.expiresAt } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Accept an invitation: verifies the email and sets the password
// @route   POST /api/auth/invitations/:token/accept
// @access  Public (needs the emailed token)
exports.acceptInvitation = async (req, res) => {
    try {
        const { password } = req.body;
        const problem = passwordProblem(password, 'admin');
        if (problem) return res.status(400).json({ message: problem });

        // Claimed in one step, so a link cannot be used twice at the same time
        const invitation = await AdminInvitation.findOneAndUpdate(openInvitation(req.params.token), { acceptedAt: new Date() }, { new: true });
        if (!invitation) return res.status(400).json({ message: INVALID });

        try {
            if (!(await inviterStillAuthorized(invitation))) return res.status(400).json({ message: INVALID });
            if (await findUserByEmail(invitation.email)) {
                return res.status(400).json({ message: 'An account with this email already exists' });
            }

            const now = new Date();
            const admin = await User.create({
                name: invitation.name,
                email: invitation.email,
                password,
                role: 'admin',
                adminAuthorizedAt: now,
                adminSessionKey: newSessionKey(),
                emailVerifiedAt: now,
                invitedBy: invitation.invitedBy
            });

            await recordSecurityEvent(admin._id, 'admin_activated', req);
            await createNotification(invitation.invitedBy, 'Invitation accepted', `${admin.name} (${admin.email}) is now an administrator.`, 'success');
            res.status(201).json({ success: true, email: admin.email });
        } catch (error) {
            // Let the person try again if the account could not be created
            await AdminInvitation.updateOne({ _id: invitation._id }, { acceptedAt: null });
            throw error;
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};
