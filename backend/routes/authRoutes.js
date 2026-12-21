const express = require('express');
const router = express.Router();
const { register, login, getMe } = require('../controllers/authController');
const { changePassword, logoutEverywhere, getSecurityLog, forgotPassword, resetPassword } = require('../controllers/securityController');
const { getInvitation, acceptInvitation } = require('../controllers/adminInviteController');
const { protect } = require('../middleware/authMiddleware');
const rateLimit = require('../utils/rateLimit');

const signInLimit = rateLimit({ max: 10, minutes: 15, onlyFailures: true, key: (req) => `${req.ip}|${String(req.body?.identifier ?? req.body?.email).toLowerCase()}` });
const linkRequestLimit = rateLimit({ max: 5, minutes: 15 });
const linkUseLimit = rateLimit({ max: 30, minutes: 15 });

router.post('/register', register);
router.post('/login', signInLimit, login);
router.get('/profile', protect, getMe); // Using middleware to protect route
router.get('/security-log', protect, getSecurityLog);
router.put('/change-password', protect, changePassword);
router.post('/logout-all', protect, logoutEverywhere);
router.post('/forgot-password', linkRequestLimit, forgotPassword);
router.put('/reset-password/:token', linkUseLimit, resetPassword);
router.get('/invitations/:token', linkUseLimit, getInvitation);
router.post('/invitations/:token/accept', linkUseLimit, acceptInvitation);

module.exports = router;
