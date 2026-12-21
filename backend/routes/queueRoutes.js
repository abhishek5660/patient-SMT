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
router.get('/admin', authorize('admin'), queue.getAdminQueue);
router.get('/admin/log', authorize('admin'), queue.getActivity);

// Doctors act on their own queue, admins on any
router.post('/call-next', authorize('doctor', 'admin'), queue.callNext);
for (const action of ['start', 'complete', 'absent']) {
    router.post(`/appointments/:id/${action}`, authorize('doctor', 'admin'), queue.act(action));
}
for (const action of ['skip', 'recall', 'cancel']) {
    router.post(`/appointments/:id/${action}`, authorize('admin'), queue.act(action));
}
router.put('/appointments/:id', authorize('admin'), queue.editAppointment);
router.post('/pause', authorize('admin'), queue.setPaused);

module.exports = router;
