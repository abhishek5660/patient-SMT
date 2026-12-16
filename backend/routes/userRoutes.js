const express = require('express');
const {
    getUserProfile,
    getDoctors,
    getMeetingLink,
    updateUserProfile
} = require('../controllers/userController');
const upload = require('../middleware/uploadMiddleware');

const router = express.Router();

const { protect, authorize } = require('../middleware/authMiddleware');

router.route('/doctors').get(protect, getDoctors);
router.get('/meeting-link', protect, authorize('doctor'), getMeetingLink);
router.route('/profile').put(protect, upload.single('profileImage'), updateUserProfile);
router.route('/:id').get(protect, getUserProfile);

module.exports = router;
