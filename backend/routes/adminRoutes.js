const express = require('express');
const {
    getAdminStats,
    getAllDoctors,
    getAllPatients,
    deleteUser,
    getAllAppointments,
    getAllPayments,
    addDoctor,
    updateDoctor,
    setDoctorApproval,
    getPatientHistory
} = require('../controllers/adminController');

const { listAdmins, inviteAdmin, revokeInvitation } = require('../controllers/adminInviteController');
const health = require('../controllers/healthController');
const { createWalkIn } = require('../controllers/walkInController');
const reception = require('../controllers/receptionController');
const leave = require('../controllers/leaveController');
const { saveClinic } = require('../controllers/placeController');

const router = express.Router();

const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorize('admin'));

router.get('/admins', listAdmins);
router.post('/invitations', inviteAdmin);
router.delete('/invitations/:id', revokeInvitation);
router.get('/stats', getAdminStats);
router.get('/doctors', getAllDoctors);
router.get('/patients', getAllPatients);
router.get('/patients/:id/history', getPatientHistory);
router.delete('/users/:id', deleteUser);
router.get('/appointments', getAllAppointments);
router.get('/payments', getAllPayments);
router.post('/doctors', addDoctor);
router.put('/doctors/:id', updateDoctor);
router.put('/doctors/:id/approval', setDoctorApproval);
router.post('/walk-in', createWalkIn);
router.get('/receptionists', reception.listReceptionists);
router.post('/receptionists', reception.addReceptionist);
router.put('/receptionists/:id', reception.updateReceptionist);
router.get('/doctors/:id/leave', leave.listLeave);
router.post('/doctors/:id/leave', leave.addLeave);
router.delete('/doctors/:id/leave/:entryId', leave.removeLeave);
router.put('/clinic', saveClinic);
router.get('/health-posts', health.listAll);
router.post('/health-posts', health.create);
router.delete('/health-posts/:id', health.remove);

module.exports = router;
