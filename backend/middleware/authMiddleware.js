const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isAuthorizedAdmin } = require('../utils/auth');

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
            user.adminSessionKey = undefined;
            req.user = user;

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
