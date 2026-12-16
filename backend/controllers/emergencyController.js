// Emergency card: what a helper needs to know, opened by scanning a QR code.
// Off until the patient turns it on, and a new code cancels every printed one.
const User = require('../models/User');
const { newCode, isCode } = require('../utils/codes');
const { BLOOD_GROUPS } = require('./donorController');

const text = (value, max) => String(value ?? '').trim().slice(0, max);

const view = (user) => ({
    enabled: Boolean(user.emergencyCode),
    code: user.emergencyCode || null,
    name: user.name,
    bloodGroup: user.bloodGroup || '',
    allergies: user.allergies || '',
    medicalConditions: user.medicalConditions || '',
    contactName: user.emergencyContact?.name || '',
    contactPhone: user.emergencyContact?.phone || '',
    contactRelation: user.emergencyContact?.relation || ''
});

// @route GET /api/emergency/mine  (patient)
exports.getMyCard = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select('+emergencyCode');
        res.set('Cache-Control', 'no-store');
        res.json({ success: true, data: view(user) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @route PUT /api/emergency/mine  (patient)
exports.saveMyCard = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select('+emergencyCode');
        const body = req.body || {};

        if (body.bloodGroup !== undefined) {
            if (body.bloodGroup && !BLOOD_GROUPS.includes(body.bloodGroup)) return res.status(400).json({ success: false, message: 'Choose a blood group' });
            user.bloodGroup = body.bloodGroup;
        }
        if (body.allergies !== undefined) user.allergies = text(body.allergies, 300);
        if (body.medicalConditions !== undefined) user.medicalConditions = text(body.medicalConditions, 300);
        if (['contactName', 'contactPhone', 'contactRelation'].some((key) => body[key] !== undefined)) {
            user.emergencyContact = {
                name: text(body.contactName ?? user.emergencyContact?.name, 80),
                phone: text(body.contactPhone ?? user.emergencyContact?.phone, 20),
                relation: text(body.contactRelation ?? user.emergencyContact?.relation, 40)
            };
        }
        // A patient who stops being a donor or has no blood group cannot stay listed
        if (!user.bloodGroup && user.donor?.available) user.set('donor.available', false);

        if (body.enabled === false) user.emergencyCode = undefined;
        else if (body.enabled === true && (!user.emergencyCode || body.newCode === true)) user.emergencyCode = newCode();

        await user.save();
        res.json({ success: true, data: view(user) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @route GET /api/public/emergency/:code
exports.showCard = async (req, res) => {
    try {
        const user = isCode(req.params.code)
            && await User.findOne({ emergencyCode: req.params.code, role: 'patient' }).select('name age gender bloodGroup allergies medicalConditions emergencyContact');
        res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
        if (!user) return res.status(404).json({ success: false, message: 'This emergency card is not active' });

        res.json({
            success: true,
            data: {
                name: user.name,
                age: user.age ?? null,
                gender: user.gender || '',
                bloodGroup: user.bloodGroup || '',
                allergies: user.allergies || '',
                medicalConditions: user.medicalConditions || '',
                contact: {
                    name: user.emergencyContact?.name || '',
                    phone: user.emergencyContact?.phone || '',
                    relation: user.emergencyContact?.relation || ''
                }
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};
