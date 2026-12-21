const jwt = require('jsonwebtoken');
const { isValidObjectId } = require('mongoose');
const User = require('../models/User');
const { isAuthorizedAdmin } = require('../utils/auth');

// The only places where a patient may act for a family member: that member's own
// medical data. Sign-in, profile, alerts and donor settings stay with the account.
const MEMBER_PATHS = ['/api/appointments', '/api/prescriptions', '/api/queue/mine', '/api/reports', '/api/invoices', '/api/payments', '/api/reviews', '/api/emergency', '/api/medical-records', '/api/vitals'];
const memberPath = (req) => {
    const path = `${req.baseUrl}${req.path}`.replace(/\/$/, '').toLowerCase();
    return MEMBER_PATHS.some((allowed) => path === allowed || path.startsWith(`${allowed}/`));
};

// Front-desk staff reach only the places their work needs. Everything else is closed to them here,
// in one list, so no older screen that treats "not a patient or doctor" as "admin" can show them
// health records, invoices or payments.
const RECEPTION_PATHS = ['/api/auth', '/api/queue', '/api/reception', '/api/users/doctors', '/api/users/profile'];
const receptionPath = (req) => {
    const path = `${req.baseUrl}${req.path}`.replace(/\/$/, '').toLowerCase();
    return RECEPTION_PATHS.some((allowed) => path === allowed || path.startsWith(`${allowed}/`));
};

const protect = async (req, res, next) => {
    let token;

    if (
        req.headers.authorization &&
        req.headers.authorization.startsWith('Bearer')
    ) {
        try {
            token = req.headers.authorization.split(' ')[1];

            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            const user = await User.findById(decoded.id).select('+adminSessionKey');
            if (!user) {
                return res.status(401).json({ message: 'Not authorized, account no longer exists' });
            }
            // The role is read from the database. Admins additionally need to be
            // authorized and to hold the current session key.
            if (user.role === 'admin' && (!isAuthorizedAdmin(user) || !user.adminSessionKey || decoded.sk !== user.adminSessionKey)) {
                return res.status(401).json({ message: 'Admin session is not valid. Please sign in again.' });
            }
            // Patient and doctor logins end when the password changes or the person signs out
            // of all devices. (Admins have their own session key above.)
            if (user.role !== 'admin') {
                const since = Math.max(user.passwordChangedAt?.getTime() || 0, user.tokensValidFrom?.getTime() || 0);
                if (since && decoded.iat < Math.floor(since / 1000)) {
                    return res.status(401).json({ message: 'Your session has ended. Please sign in again.' });
                }
            }
            if (user.role === 'receptionist' && !receptionPath(req)) {
                return res.status(403).json({ message: 'Reception accounts cannot open this' });
            }
            user.adminSessionKey = undefined;
            req.user = user;

            const wanted = req.headers['x-member'];
            if (wanted && user.role === 'patient' && memberPath(req)) {
                const member = isValidObjectId(wanted)
                    && await User.findOne({ _id: wanted, managedBy: user._id, familyRemoved: { $ne: true } });
                // Never fall back to the account: a booking must not go to the wrong person
                if (!member) return res.status(403).json({ message: 'That family member is not on your account', code: 'NOT_FAMILY' });
                req.account = user;
                req.user = member;
            }

            next();
        } catch (error) {
            console.error(error);
            res.status(401).json({ message: 'Not authorized, token failed' });
        }
    }

    if (!token) {
        res.status(401).json({ message: 'Not authorized, no token' });
    }
};

const authorize = (...roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({
                message: `User role ${req.user.role} is not authorized to access this route`
            });
        }
        next();
    };
};

module.exports = { protect, authorize };
