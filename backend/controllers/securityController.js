const crypto = require('crypto');
const User = require('../models/User');
const { recordSecurityEvent } = require('../utils/securityLog');
const { generateToken, hashToken } = require('../utils/auth');
const { passwordProblem } = require('../utils/passwordPolicy');
const { sendLink, deliveryMode, frontendUrl } = require('../utils/linkMail');

const LINK_MINUTES = 15;
const RESEND_WAIT_MS = 60 * 1000;

// @desc    Change password while signed in
// @route   PUT /api/auth/change-password
// @access  Private
exports.changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (typeof currentPassword !== 'string' || !currentPassword) {
            return res.status(400).json({ message: 'Please enter your current password' });
        }
        const problem = passwordProblem(newPassword, req.user.role);
        if (problem) {
            return res.status(400).json({ message: problem });
        }

        const user = await User.findById(req.user.id).select('+password +adminSessionKey');
        if (!(await user.matchPassword(currentPassword))) {
            return res.status(400).json({ message: 'Current password is incorrect' });
        }

        user.password = newPassword;
        await user.save();
        await recordSecurityEvent(user._id, 'password_changed', req);

        // A fresh token keeps this session signed in after older ones are dropped
        res.json({ success: true, passwordChangedAt: user.passwordChangedAt, token: generateToken(user) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Sign out of every device (all older logins stop working)
// @route   POST /api/auth/logout-all
// @access  Private/Patient or Doctor
exports.logoutEverywhere = async (req, res) => {
    try {
        if (req.user.role === 'admin') {
            return res.status(403).json({ message: 'Admin sessions end when the admin password is changed' });
        }
        await User.updateOne({ _id: req.user._id }, { $set: { tokensValidFrom: new Date() } });
        await recordSecurityEvent(req.user._id, 'signed_out_everywhere', req);
        const user = await User.findById(req.user._id);
        // This device gets a fresh login so it stays signed in
        res.json({ success: true, token: generateToken(user) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Recent account activity of the signed-in user
// @route   GET /api/auth/security-log
// @access  Private
exports.getSecurityLog = async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select('+securityLog');
        res.json({
            success: true,
            data: [...(user.securityLog || [])].reverse(),
            passwordChangedAt: user.passwordChangedAt
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Send a password reset link
// @route   POST /api/auth/forgot-password
// @access  Public
exports.forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        if (typeof email !== 'string' || !email.trim()) {
            return res.status(400).json({ message: 'Please enter your email address' });
        }

        const user = await User.findOne({ email: email.trim() }).select('+resetPasswordExpire');
        const issuedAt = user?.resetPasswordExpire ? user.resetPasswordExpire.getTime() - LINK_MINUTES * 60 * 1000 : 0;

        if (user && frontendUrl() && Date.now() - issuedAt > RESEND_WAIT_MS) {
            const token = crypto.randomBytes(32).toString('hex');
            await User.updateOne({ _id: user._id }, {
                resetPasswordToken: hashToken(token),
                resetPasswordExpire: new Date(Date.now() + LINK_MINUTES * 60 * 1000)
            });
            await recordSecurityEvent(user._id, 'reset_requested', req);

            // Not awaited, so the response time does not reveal whether the account exists
            sendLink({
                to: user.email,
                name: user.name,
                subject: 'Reset your MedCare password',
                intro: 'Use the link below to choose a new password.',
                action: 'Reset my password',
                link: `${frontendUrl()}/reset-password/${token}`,
                minutes: LINK_MINUTES
            }).catch((error) => console.error('Could not send reset email:', error.message));
        } else if (!frontendUrl()) {
            console.warn('Password reset requested, but FRONTEND_URL is not set.');
        }

        // The same answer whether or not the address is registered
        res.json({ success: true, delivery: deliveryMode() });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Set a new password using the emailed link
// @route   PUT /api/auth/reset-password/:token
// @access  Public
exports.resetPassword = async (req, res) => {
    try {
        const { password } = req.body;

        const user = await User.findOne({
            resetPasswordToken: hashToken(req.params.token),
            resetPasswordExpire: { $gt: new Date() }
        }).select('+resetPasswordToken +resetPasswordExpire');

        if (!user) {
            return res.status(400).json({ message: 'This reset link is invalid or has expired' });
        }

        const problem = passwordProblem(password, user.role);
        if (problem) {
            return res.status(400).json({ message: problem });
        }

        user.password = password;
        user.resetPasswordToken = undefined;
        user.resetPasswordExpire = undefined;
        await user.save();
        await recordSecurityEvent(user._id, 'password_reset', req);

        res.json({ success: true });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};
