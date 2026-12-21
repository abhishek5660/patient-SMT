const express = require('express');
const { createWalkIn } = require('../controllers/walkInController');
const { protect, authorize } = require('../middleware/authMiddleware');

// The front desk: walk-in tokens. The same action stays available to admins at /api/admin/walk-in.
const router = express.Router();
router.use(protect);
router.use(authorize('receptionist', 'admin'));

router.post('/walk-in', createWalkIn);

module.exports = router;
