// Blood donor finder. Only patients who chose to be donors are listed, and only
// signed-in people can search.
const User = require('../models/User');

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// @route GET /api/donors?bloodGroup=O+&city=Shimla
exports.searchDonors = async (req, res) => {
    try {
        const bloodGroup = String(req.query.bloodGroup || '').trim().toUpperCase();
        const city = String(req.query.city || '').trim();
        if (!BLOOD_GROUPS.includes(bloodGroup)) return res.status(400).json({ success: false, message: 'Choose a blood group' });
        if (city.length < 2 || city.length > 60) return res.status(400).json({ success: false, message: 'Enter a city or town name' });

        const donors = await User.find({
            _id: { $ne: req.user._id },
            role: 'patient',
            'donor.available': true,
            bloodGroup,
            city: new RegExp(`^${escapeRegex(city)}$`, 'i')
        }).select('name bloodGroup city phone donor').sort({ name: 1 }).limit(30).lean();

        res.set('Cache-Control', 'no-store');
        res.json({
            success: true,
            data: donors.map((d) => ({
                id: d._id, name: d.name, bloodGroup: d.bloodGroup, city: d.city, phone: d.phone,
                lastDonated: d.donor?.lastDonated || null
            }))
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

exports.BLOOD_GROUPS = BLOOD_GROUPS;
