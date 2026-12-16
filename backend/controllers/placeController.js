// The clinic's place on the map, and looking up a place by name
const Clinic = require('../models/Clinic');
const { readPoint, findPlace } = require('../utils/geo');

const view = (clinic) => ({
    name: clinic?.name || '',
    address: clinic?.address || '',
    phone: clinic?.phone || '',
    lat: clinic?.lat ?? null,
    lng: clinic?.lng ?? null
});

const fail = (res, error) => {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
};

// @route GET /api/public/clinic
exports.getClinic = async (req, res) => {
    try {
        const clinic = await Clinic.findOne({ key: 'main' }).lean();
        res.set('Cache-Control', 'public, max-age=60');
        res.json({ success: true, data: view(clinic) });
    } catch (error) {
        fail(res, error);
    }
};

// @route PUT /api/admin/clinic  (admin)
exports.saveClinic = async (req, res) => {
    try {
        const clean = (key) => String(req.body?.[key] ?? '').trim();
        const clinic = { name: clean('name'), address: clean('address'), phone: clean('phone') };
        const refuse = (message) => res.status(400).json({ success: false, message });
        if (clinic.name.length > 120 || clinic.address.length > 300 || clinic.phone.length > 20) return refuse('One of the fields is too long');
        if (clinic.phone && !/^[0-9+() -]{3,20}$/.test(clinic.phone)) return refuse('Enter a valid phone number');
        const point = readPoint(req.body?.lat, req.body?.lng);
        if (point === false) return refuse('The map location is not valid');

        const saved = await Clinic.findOneAndUpdate(
            { key: 'main' },
            { $set: { ...clinic, lat: point?.lat ?? null, lng: point?.lng ?? null, updatedBy: req.user._id } },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        );
        res.json({ success: true, data: view(saved) });
    } catch (error) {
        fail(res, error);
    }
};

// @route GET /api/places/find?q=  (signed in)
exports.find = async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2 || q.length > 120) return res.status(400).json({ success: false, message: 'Enter the name of a place' });
    try {
        res.json({ success: true, data: await findPlace(q) });
    } catch (error) {
        console.error('Place search failed:', error.message);
        res.status(502).json({ success: false, message: 'Map search is not available right now' });
    }
};
