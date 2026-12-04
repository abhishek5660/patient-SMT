const express = require('express');
const router = express.Router();
const { register, login, getMe } = require('../controllers/authController');
const { changePassword, getSecurityLog, forgotPassword, resetPassword } = require('../controllers/securityController');
const { protect } = require('../middleware/authMiddleware');

router.post('/register', register);
router.post('/login', login);
router.get('/profile', protect, getMe); // Using middleware to protect route
router.get('/security-log', protect, getSecurityLog);
router.put('/change-password', protect, changePassword);
router.post('/forgot-password', forgotPassword);
router.put('/reset-password/:token', resetPassword);

module.exports = router;
