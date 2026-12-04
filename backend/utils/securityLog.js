const User = require('../models/User');

// How many recent account events are kept for each user
const KEEP = 25;

// Adds an entry to a user's security log. A logging problem never blocks the request.
const recordSecurityEvent = async (userId, event, req) => {
    try {
        const entry = {
            event,
            ip: req.ip,
            device: String(req.headers['user-agent'] || '').slice(0, 300),
            at: new Date()
        };
        await User.updateOne({ _id: userId }, { $push: { securityLog: { $each: [entry], $slice: -KEEP } } });
    } catch (error) {
        console.error('Could not write security log:', error.message);
    }
};

module.exports = { recordSecurityEvent };
