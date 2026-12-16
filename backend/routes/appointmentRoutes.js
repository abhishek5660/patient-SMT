const express = require('express');
const {
    bookAppointment,
    getAppointments,
    getSlots,
    getJoinLink,
    updateAppointmentStatus,
    deleteAppointment
} = require('../controllers/appointmentController');

const router = express.Router();

const { protect, authorize } = require('../middleware/authMiddleware');

router.route('/')
    .post(protect, authorize('patient'), bookAppointment)
    .get(protect, getAppointments);

router.get('/slots', protect, getSlots);
router.get('/:id/join', protect, authorize('patient', 'doctor'), getJoinLink);

router.route('/:id')
    .put(protect, authorize('doctor', 'admin', 'patient'), updateAppointmentStatus)
    .delete(protect, authorize('admin'), deleteAppointment);

module.exports = router;
