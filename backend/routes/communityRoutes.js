// Signed-in features: blood donors, the patient's emergency card and visit ratings
const express = require('express');
const family = require('../controllers/familyController');
const places = require('../controllers/placeController');
const vitals = require('../controllers/vitalController');
const rateLimit = require('../utils/rateLimit');
const { protect, authorize } = require('../middleware/authMiddleware');
const { searchDonors } = require('../controllers/donorController');
const { getMyCard, saveMyCard } = require('../controllers/emergencyController');
const { saveReview, myReviews, doctorReviews } = require('../controllers/reviewController');

const router = express.Router();

// Limited per account, so the donor list cannot be copied out
router.get('/donors', protect, rateLimit({ max: 30, minutes: 10, key: (req) => String(req.user._id) }), searchDonors);
router.route('/emergency/mine')
    .get(protect, authorize('patient'), getMyCard)
    .put(protect, authorize('patient'), saveMyCard);
router.post('/reviews', protect, authorize('patient'), saveReview);
router.get('/reviews/mine', protect, authorize('patient'), myReviews);
router.get('/reviews/doctor', protect, authorize('doctor'), doctorReviews);

// Health readings (blood pressure, heart rate, sugar): the account itself or a family member
router.get('/vitals', protect, authorize('patient'), vitals.list);
router.post('/vitals', protect, authorize('patient'), rateLimit({ max: 60, minutes: 10, key: (req) => String(req.user._id) }), vitals.add);
router.delete('/vitals/:id', protect, authorize('patient'), vitals.remove);

// Finding a place by name, for the map
router.get('/places/find', protect, rateLimit({ max: 30, minutes: 10, key: (req) => String(req.user._id) }), places.find);

// Family members: always the signed-in account itself
router.get('/family', protect, authorize('patient'), family.list);
router.post('/family', protect, authorize('patient'), family.add);
router.put('/family/:id', protect, authorize('patient'), family.update);
router.delete('/family/:id', protect, authorize('patient'), family.remove);

module.exports = router;
