const express = require('express');
const rateLimit = require('../utils/rateLimit');
const { listDoctors, tokenStatus } = require('../controllers/publicController');

const router = express.Router();

const tenDigits = (req) => String(req.body?.phone || '').replace(/\D/g, '').slice(-10) || req.ip;

router.get('/doctors', rateLimit({ max: 120, minutes: 10 }), listDoctors);
// Limited per visitor and per number, so numbers cannot be tried one after another
router.post('/token-status',
    rateLimit({ max: 40, minutes: 10 }),
    rateLimit({ max: 15, minutes: 10, key: tenDigits }),
    tokenStatus);

module.exports = router;
