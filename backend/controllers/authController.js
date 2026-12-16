const User = require('../models/User');
const AdminInvitation = require('../models/AdminInvitation');
const bcrypt = require('bcryptjs');
const { createNotification } = require('./notificationController');
const { recordSecurityEvent } = require('../utils/securityLog');
const { generateToken, newSessionKey, isAuthorizedAdmin } = require('../utils/auth');
const { passwordProblem } = require('../utils/passwordPolicy');

// Only these roles can be chosen on the public sign-up page
const PUBLIC_ROLES = ['patient', 'doctor'];

// @desc    Register new user
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res) => {
    // Only these fields are read, so nothing else in the request reaches the account
    const { name, email, password, gender, phone } = req.body;
    const role = req.body.role || 'patient';

    if (!PUBLIC_ROLES.includes(role)) {
        return res.status(403).json({ message: 'Only patient and doctor accounts can be registered. Admins join by invitation.' });
    }
    if (typeof name !== 'string' || typeof email !== 'string' || !name.trim() || !email.trim()) {
        return res.status(400).json({ message: 'Please enter your name and email' });
    }
    const problem = passwordProblem(password, role);
    if (problem) {
        return res.status(400).json({ message: problem });
    }

    try {
        const userExists = await User.findOne({ email });
        // An address with a pending admin invitation is reserved for that invitation
        const reserved = await AdminInvitation.exists({ email: email.trim().toLowerCase(), acceptedAt: null, expiresAt: { $gt: new Date() } });

        if (userExists || reserved) {
            return res.status(400).json({ message: 'User already exists' });
        }

        const user = await User.create({
            name,
            email,
            password,
            role,
            gender,
            phone
        });

        if (user) {
            // Create Welcome Notification
            await createNotification(
                user._id,
                'Welcome to MedCare!',
                `Hello ${user.name}, welcome to MedCare. You can now book appointments and see your records.`,
                'info'
            );

            res.status(201).json({
                _id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                token: generateToken(user),
            });
        } else {
            res.status(400).json({ message: 'Invalid user data' });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Authenticate a user
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res) => {
    const { email, password } = req.body;

    // Plain text only, so query operators cannot be passed in place of an email
    if (typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ message: 'Please enter your email and password' });
    }

    try {
        const user = await User.findOne({ email }).select('+password +adminSessionKey');

        if (user && (await user.matchPassword(password))) {
            if (user.role === 'admin') {
                if (!isAuthorizedAdmin(user)) {
                    await recordSecurityEvent(user._id, 'login_failed', req);
                    return res.status(403).json({ message: 'This admin account is not authorized. Ask an existing admin for an invitation.' });
                }
                if (!user.adminSessionKey) {
                    user.adminSessionKey = newSessionKey();
                    await User.updateOne({ _id: user._id }, { adminSessionKey: user.adminSessionKey });
                }
            }
            await recordSecurityEvent(user._id, 'login', req);
            res.json({
                _id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                language: user.language,
                token: generateToken(user),
            });
        } else {
            if (user) await recordSecurityEvent(user._id, 'login_failed', req);
            res.status(401).json({ message: 'Invalid email or password' });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Get user profile
// @route   GET /api/auth/profile
// @access  Private
exports.getMe = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        res.json(user);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};
