const express = require('express');
const rateLimit = require('../utils/rateLimit');
const { listDoctors, tokenStatus, display } = require('../controllers/publicController');
const { listPublic } = require('../controllers/healthController');
const { showCard } = require('../controllers/emergencyController');
const { getClinic } = require('../controllers/placeController');
const { verify } = require('../controllers/prescriptionController');

const router = express.Router();

const tenDigits = (req) => String(req.body?.phone || '').replace(/\D/g, '').slice(-10) || req.ip;

router.get('/doctors', rateLimit({ max: 120, minutes: 10 }), listDoctors);
// Limited per visitor and per number, so numbers cannot be tried one after another
router.post('/token-status',
    rateLimit({ max: 40, minutes: 10 }),
    rateLimit({ max: 15, minutes: 10, key: tenDigits }),
    tokenStatus);

// A waiting room screen asks every few seconds
router.get('/display', rateLimit({ max: 400, minutes: 10 }), display);
router.get('/clinic', rateLimit({ max: 120, minutes: 10 }), getClinic);
router.get('/health-posts', rateLimit({ max: 120, minutes: 10 }), listPublic);
router.get('/emergency/:code', rateLimit({ max: 60, minutes: 10 }), showCard);
router.get('/verify/:code', rateLimit({ max: 60, minutes: 10 }), verify);

module.exports = router;
