const express = require('express');
const {
    getMyPrescriptions,
    addPrescription,
    setReminders
} = require('../controllers/prescriptionController');

const router = express.Router();

const { protect, authorize } = require('../middleware/authMiddleware');

router.route('/')
    .get(protect, getMyPrescriptions)
    .post(protect, addPrescription);

router.put('/:id/reminders', protect, authorize('patient'), setReminders);

module.exports = router;
