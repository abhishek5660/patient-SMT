const express = require('express');
const queue = require('../controllers/queueController');
const { openStream } = require('../utils/realtime');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect);

router.get('/stream', openStream);

router.get('/mine', authorize('patient'), queue.getMyQueue);
router.get('/doctor', authorize('doctor'), queue.getDoctorQueue);
router.get('/appointments/:id/summary', authorize('doctor'), queue.getSummary);
// The front desk (admin and receptionist) sees and runs the whole queue
router.get('/admin', authorize('admin', 'receptionist'), queue.getAdminQueue);
router.get('/admin/log', authorize('admin', 'receptionist'), queue.getActivity);

// Doctors act on their own queue, admins on any
router.post('/call-next', authorize('doctor', 'admin', 'receptionist'), queue.callNext);
// Starting and finishing a consultation stays with the doctor and admin
for (const action of ['start', 'complete']) {
    router.post(`/appointments/:id/${action}`, authorize('doctor', 'admin'), queue.act(action));
}
router.post('/appointments/:id/absent', authorize('doctor', 'admin', 'receptionist'), queue.act('absent'));
for (const action of ['skip', 'recall', 'cancel']) {
    router.post(`/appointments/:id/${action}`, authorize('admin', 'receptionist'), queue.act(action));
}
router.put('/appointments/:id', authorize('admin', 'receptionist'), queue.editAppointment);
router.post('/pause', authorize('admin', 'receptionist'), queue.setPaused);

module.exports = router;
