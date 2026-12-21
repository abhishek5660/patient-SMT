const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// An account is an Admin only when it was created by the setup script or by
// accepting an invitation. The role field on its own is never enough.
const isAuthorizedAdmin = (user) => Boolean(user && user.role === 'admin' && user.adminAuthorizedAt);

const newSessionKey = () => crypto.randomBytes(24).toString('hex');

// Admin tokens also carry a random key that is stored in the database. It makes
// them impossible to forge from the signing secret alone, and changing the
// password replaces it, which signs out every older session.
const generateToken = (user) => {
    const payload = { id: user._id };
    if (isAuthorizedAdmin(user)) payload.sk = user.adminSessionKey;
    return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: { admin: '1d', doctor: '7d' }[user.role] || '30d' });
};

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

module.exports = { isAuthorizedAdmin, newSessionKey, generateToken, hashToken };
