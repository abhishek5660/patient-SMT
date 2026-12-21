// Front-desk staff accounts. Only an admin can create, change or remove them: there is no
// public sign-up for this role. A receptionist works the token queue and gives walk-in tokens,
// and cannot see prescriptions, reports, health readings, payments or admin settings.
const { isValidObjectId } = require('mongoose');
const User = require('../models/User');
const { passwordProblem } = require('../utils/passwordPolicy');
const { recordSecurityEvent } = require('../utils/securityLog');

const clean = (value) => (typeof value === 'string' ? value.trim() : '');
const shown = 'name email phone createdAt';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// @desc    List reception staff
// @route   GET /api/admin/receptionists
// @access  Private/Admin
exports.listReceptionists = async (req, res) => {
    try {
        const staff = await User.find({ role: 'receptionist' }).select(shown).sort({ name: 1 }).lean();
        res.set('Cache-Control', 'no-store');
        res.json({ success: true, data: staff });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Add a receptionist
// @route   POST /api/admin/receptionists
// @access  Private/Admin
exports.addReceptionist = async (req, res) => {
    try {
        const name = clean(req.body.name);
        const email = clean(req.body.email).toLowerCase();
        const phone = clean(req.body.phone);
        if (!name || name.length > 100) return res.status(400).json({ success: false, message: 'Enter the name of the staff member' });
        if (!EMAIL.test(email) || email.length > 200) return res.status(400).json({ success: false, message: 'Enter a valid email address' });
        const problem = passwordProblem(req.body.password, 'receptionist');
        if (problem) return res.status(400).json({ success: false, message: problem });
        if (await User.findOne({ email })) return res.status(409).json({ success: false, message: 'An account with this email already exists' });

        const user = await User.create({ name, email, phone: phone || undefined, password: req.body.password, role: 'receptionist' });
        await recordSecurityEvent(user._id, 'account_created', req);
        res.status(201).json({ success: true, data: { _id: user._id, name: user.name, email: user.email, phone: user.phone || '' } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Change a receptionist's name, phone, email or password
// @route   PUT /api/admin/receptionists/:id
// @access  Private/Admin
exports.updateReceptionist = async (req, res) => {
    try {
        const user = isValidObjectId(req.params.id) && await User.findOne({ _id: req.params.id, role: 'receptionist' }).select('+password');
        if (!user) return res.status(404).json({ success: false, message: 'Staff member not found' });

        if (req.body.name !== undefined) {
            const name = clean(req.body.name);
            if (!name || name.length > 100) return res.status(400).json({ success: false, message: 'Enter the name of the staff member' });
            user.name = name;
        }
        if (req.body.phone !== undefined) user.phone = clean(req.body.phone) || undefined;
        if (req.body.email !== undefined) {
            const email = clean(req.body.email).toLowerCase();
            if (!EMAIL.test(email) || email.length > 200) return res.status(400).json({ success: false, message: 'Enter a valid email address' });
            if (email !== user.email && await User.findOne({ email })) return res.status(409).json({ success: false, message: 'An account with this email already exists' });
            user.email = email;
        }
        let passwordChanged = false;
        if (req.body.password !== undefined && req.body.password !== '') {
            const problem = passwordProblem(req.body.password, 'receptionist');
            if (problem) return res.status(400).json({ success: false, message: problem });
            user.password = req.body.password; // the model hashes it, and older logins stop working
            passwordChanged = true;
        }
        await user.save();
        if (passwordChanged) await recordSecurityEvent(user._id, 'password_changed', req);
        res.json({ success: true, data: { _id: user._id, name: user.name, email: user.email, phone: user.phone || '' } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};
