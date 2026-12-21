const User = require('../models/User');
const AdminInvitation = require('../models/AdminInvitation');
const bcrypt = require('bcryptjs');
const { createNotification } = require('./notificationController');
const { recordSecurityEvent } = require('../utils/securityLog');
const { generateToken, newSessionKey, isAuthorizedAdmin } = require('../utils/auth');
const { passwordProblem } = require('../utils/passwordPolicy');
const { lastTen, matchingPhone } = require('../utils/phone');
const { isNoLogin, cannotSignIn, phoneLoginEmail } = require('../utils/noLogin');

// People may sign in with a phone number instead of an email (not admins)
const PHONE_LOGIN_ROLES = ['patient', 'doctor', 'receptionist'];
const looksLikeEmail = (value) => value.includes('@');

// The email to show: a stand-in address for phone-only accounts is never shown
const shownEmail = (user) => (isNoLogin(user.email) ? '' : user.email);

// Accounts that can be signed into with this phone number
const phoneAccounts = async (phone, select = '') => {
    const ten = lastTen(phone);
    if (!ten) return [];
    const found = await User.find({ phone: matchingPhone(ten), role: { $in: PHONE_LOGIN_ROLES } }).select(select);
    return found.filter((user) => !cannotSignIn(user.email));
};

// Only these roles can be chosen on the public sign-up page
const PUBLIC_ROLES = ['patient', 'doctor'];

// @desc    Register new user
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res) => {
    // Only these fields are read, so nothing else in the request reaches the account
    const { name, password, gender } = req.body;
    const role = req.body.role || 'patient';
    const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
    const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';

    if (!PUBLIC_ROLES.includes(role)) {
        return res.status(403).json({ message: 'Only patient and doctor accounts can be registered. Admins join by invitation.' });
    }
    if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ message: 'Please enter your name' });
    }
    // Either an email or a phone number is needed to sign in later
    if (!email && !phone) {
        return res.status(400).json({ message: 'Please enter your email or phone number' });
    }
    const ten = lastTen(phone);
    if (phone && !ten) {
        return res.status(400).json({ message: 'Please enter a valid 10 digit phone number' });
    }
    const problem = passwordProblem(password, role);
    if (problem) {
        return res.status(400).json({ message: problem });
    }

    try {
        // With no email the phone number is the sign-in name, so only one account may hold it
        const loginEmail = email || phoneLoginEmail(ten);
        const userExists = await User.findOne({ email: loginEmail })
            || (!email && (await phoneAccounts(phone)).length > 0);
        // An address with a pending admin invitation is reserved for that invitation
        const reserved = email && await AdminInvitation.exists({ email: email.toLowerCase(), acceptedAt: null, expiresAt: { $gt: new Date() } });

        if (userExists || reserved) {
            return res.status(400).json({ message: 'User already exists' });
        }

        const user = await User.create({
            name,
            email: loginEmail,
            password,
            role,
            gender,
            phone: phone || undefined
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
                email: shownEmail(user),
                role: user.role,
                token: generateToken(user),
            });
        } else {
            res.status(400).json({ message: 'Invalid user data' });
        }
    } catch (error) {
        if (error?.code === 11000) return res.status(400).json({ message: 'User already exists' });
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Authenticate a user
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res) => {
    // "email" still works; "identifier" can be an email or a phone number
    const identifier = typeof req.body.identifier === 'string' ? req.body.identifier : req.body.email;
    const { password } = req.body;

    // Plain text only, so query operators cannot be passed in place of an email
    if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier.trim()) {
        return res.status(400).json({ message: 'Please enter your email or phone number and password' });
    }
    const who = identifier.trim();

    try {
        let user = null;
        if (looksLikeEmail(who)) {
            user = await User.findOne({ email: who }).select('+password +adminSessionKey');
            if (user && !(await user.matchPassword(password))) {
                await recordSecurityEvent(user._id, 'login_failed', req);
                user = null;
            }
        } else {
            // A phone number may be on more than one account; only the one whose password fits signs in
            const candidates = await phoneAccounts(who, '+password +adminSessionKey');
            const matches = [];
            for (const candidate of candidates) {
                if (await candidate.matchPassword(password)) matches.push(candidate);
                else await recordSecurityEvent(candidate._id, 'login_failed', req);
            }
            if (matches.length === 1) user = matches[0];
        }

        if (!user) {
            return res.status(401).json({ message: 'Invalid email, phone number or password' });
        }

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
            email: shownEmail(user),
            role: user.role,
            language: user.language,
            token: generateToken(user),
        });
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
