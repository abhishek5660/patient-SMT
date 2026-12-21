const express = require('express');
const {
    getDoctorStats,
    getDoctorAppointments,
    getDoctorPatients,
    updateAppointmentStatus,
    bookForPatient
} = require('../controllers/doctorController');

const leave = require('../controllers/leaveController');

const router = express.Router();

const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorize('doctor'));

router.get('/stats', getDoctorStats);
router.get('/appointments', getDoctorAppointments);
router.post('/appointments', bookForPatient);
router.get('/patients', getDoctorPatients);
router.put('/appointments/:id', updateAppointmentStatus);
router.get('/leave', leave.listLeave);
router.post('/leave', leave.addLeave);
router.delete('/leave/:entryId', leave.removeLeave);

module.exports = router;
