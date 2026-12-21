const express = require('express');
const {
    getMyPrescriptions,
    addPrescription,
    setReminders,
    askRefill
} = require('../controllers/prescriptionController');

const router = express.Router();

const { protect, authorize } = require('../middleware/authMiddleware');

router.route('/')
    .get(protect, getMyPrescriptions)
    .post(protect, addPrescription);

router.put('/:id/reminders', protect, authorize('patient'), setReminders);
router.post('/:id/refill', protect, authorize('patient'), askRefill);

module.exports = router;
