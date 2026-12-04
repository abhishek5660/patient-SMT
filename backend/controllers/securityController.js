const crypto = require('crypto');
const User = require('../models/User');
const { recordSecurityEvent } = require('../utils/securityLog');
const { sendEmail, isEmailConfigured } = require('../utils/sendEmail');

const LINK_MINUTES = 15;
const RESEND_WAIT_MS = 60 * 1000;

const isDevelopment = () => process.env.NODE_ENV === 'development';
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const isValidPassword = (value) => typeof value === 'string' && value.trim().length >= 6;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// The address in the email comes from server settings only, never from the request
const frontendUrl = () => (process.env.FRONTEND_URL || (isDevelopment() ? 'http://localhost:5173' : '')).replace(/\/+$/, '');

// @desc    Change password while signed in
// @route   PUT /api/auth/change-password
// @access  Private
exports.changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (typeof currentPassword !== 'string' || !currentPassword) {
            return res.status(400).json({ message: 'Please enter your current password' });
        }
        if (!isValidPassword(newPassword)) {
            return res.status(400).json({ message: 'New password must be at least 6 characters' });
        }

        const user = await User.findById(req.user.id).select('+password');
        if (!(await user.matchPassword(currentPassword))) {
            return res.status(400).json({ message: 'Current password is incorrect' });
        }

        user.password = newPassword;
        await user.save();
        await recordSecurityEvent(user._id, 'password_changed', req);

        res.json({ success: true, passwordChangedAt: user.passwordChangedAt });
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

const deliverResetLink = async (user, link) => {
    if (isEmailConfigured()) {
        await sendEmail({
            to: user.email,
            name: user.name,
            subject: 'Reset your MedCare password',
            html: `<p>Hello ${escapeHtml(user.name)},</p>
                <p>Use the link below to choose a new password. It works once and expires in ${LINK_MINUTES} minutes.</p>
                <p><a href="${link}">Reset my password</a></p>
                <p>If you did not ask for this, you can ignore this email.</p>`
        });
    } else if (isDevelopment()) {
        console.log(`\nPassword reset link for ${user.email} (email is not set up, so it is shown here):\n${link}\n`);
    } else {
        console.warn('Password reset requested, but email is not set up (BREVO_API_KEY, MAIL_FROM).');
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
            deliverResetLink(user, `${frontendUrl()}/reset-password/${token}`)
                .catch((error) => console.error('Could not send reset email:', error.message));
        } else if (!frontendUrl()) {
            console.warn('Password reset requested, but FRONTEND_URL is not set.');
        }

        // The same answer whether or not the address is registered
        const delivery = isEmailConfigured() && frontendUrl() ? 'email' : isDevelopment() ? 'console' : 'unavailable';
        res.json({ success: true, delivery });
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
        if (!isValidPassword(password)) {
            return res.status(400).json({ message: 'Password must be at least 6 characters' });
        }

        const user = await User.findOne({
            resetPasswordToken: hashToken(req.params.token),
            resetPasswordExpire: { $gt: new Date() }
        }).select('+resetPasswordToken +resetPasswordExpire');

        if (!user) {
            return res.status(400).json({ message: 'This reset link is invalid or has expired' });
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
