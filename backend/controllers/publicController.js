// Pages anyone can open without signing in: the doctor list and "where is my token".
// Nothing here shows a patient's name, reason for visit or contact details.
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const queue = require('../utils/queue');
const { today } = require('../utils/clinicTime');
const { weeklyHours, slotLength } = require('../utils/slots');
const { lastTen, matchingPhone } = require('../utils/phone');
const { ratingsFor } = require('./reviewController');

// @route GET /api/public/doctors
exports.listDoctors = async (req, res) => {
    try {
        const doctors = await User.find({ role: 'doctor', isApproved: true })
            .select('name specialization experience qualifications consultationFee availableSlots slotMinutes')
            .sort({ name: 1 })
            .lean();

        // Who is being seen right now, and how many are waiting, for today
        const rows = await Appointment.aggregate([
            { $match: { 'token.day': today(), status: { $in: queue.OPEN }, doctor: { $in: doctors.map((d) => d._id) } } },
            {
                $group: {
                    _id: '$doctor',
                    waiting: { $sum: { $cond: [{ $in: [{ $ifNull: ['$token.state', 'waiting'] }, queue.ACTIVE] }, 0, 1] } },
                    serving: { $max: { $cond: [{ $in: ['$token.state', queue.ACTIVE] }, '$token.number', null] } }
                }
            }
        ]);
        const live = new Map(rows.map((row) => [String(row._id), row]));
        const ratings = await ratingsFor(doctors.map((d) => d._id));

        res.set('Cache-Control', 'public, max-age=15');
        res.json({
            success: true,
            data: doctors.map((doctor) => {
                const hours = weeklyHours(doctor);
                const now = live.get(String(doctor._id));
                return {
                    id: doctor._id,
                    name: doctor.name,
                    specialization: doctor.specialization || '',
                    experience: doctor.experience ?? null,
                    qualifications: doctor.qualifications || '',
                    fee: doctor.consultationFee ?? null,
                    timings: hours.rows.map((row) => ({ day: row.day, from: row.startTime, to: row.endTime })),
                    defaultTimings: hours.isDefault,
                    slotMinutes: slotLength(doctor),
                    nowServing: now?.serving ?? null,
                    waiting: now?.waiting ?? 0,
                    rating: ratings.get(String(doctor._id)) || null
                };
            })
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @route GET /api/public/display
// For a waiting room screen: token numbers only, never names
exports.display = async (req, res) => {
    try {
        const day = today();
        const busy = await Appointment.distinct('doctor', { 'token.day': day, status: { $ne: 'cancelled' } });
        const doctors = await User.find({ _id: { $in: busy }, role: 'doctor', isApproved: true })
            .select('name specialization').sort({ name: 1 }).lean();

        const data = [];
        for (const doctor of doctors) {
            const snap = await queue.snapshot(doctor._id, day);
            data.push({
                id: doctor._id,
                name: doctor.name,
                specialization: doctor.specialization || '',
                nowServing: snap.current ? queue.label(snap.current.token.number) : null,
                next: snap.waiting.slice(0, 4).map((item) => queue.label(item.token.number)),
                waiting: snap.waiting.length,
                paused: snap.paused
            });
        }
        res.set('Cache-Control', 'public, max-age=5');
        res.json({ success: true, data });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @route POST /api/public/token-status   { phone }
exports.tokenStatus = async (req, res) => {
    try {
        const ten = lastTen(req.body?.phone);
        if (!ten) return res.status(400).json({ success: false, message: 'Enter the 10-digit mobile number used for your booking' });

        const patients = await User.find({ role: 'patient', phone: matchingPhone(ten) }).select('_id').lean();
        const day = today();
        const visits = patients.length
            ? await Appointment.find({
                patient: { $in: patients.map((p) => p._id) },
                'token.day': day,
                status: { $ne: 'cancelled' }
            }).populate('doctor', 'name').lean()
            : [];

        // The same answer whether or not the number is registered
        const doctors = [...new Set(visits.filter((v) => v.doctor).map((v) => String(v.doctor._id)))];
        const queues = new Map();
        for (const id of doctors) queues.set(id, await queue.snapshot(id, day));

        const data = visits
            .filter((visit) => visit.doctor)
            .sort((a, b) => a.appointmentDate - b.appointmentDate)
            .map((visit) => {
                const snap = queues.get(String(visit.doctor._id));
                const item = snap.items.find((row) => String(row._id) === String(visit._id));
                const state = item ? item.state : queue.stateOf(visit);
                const waiting = state === 'waiting' && item;
                return {
                    token: queue.label(visit.token.number),
                    doctor: visit.doctor.name,
                    appointmentDate: visit.appointmentDate,
                    status: waiting ? queue.patientStatus(item, snap) : state === 'called' ? 'your_turn' : state === 'serving' ? 'in_progress' : state,
                    nowServing: snap.current ? queue.label(snap.current.token.number) : null,
                    ahead: waiting ? item.ahead : null,
                    waitMinutes: waiting ? item.waitMinutes : null,
                    paused: snap.paused
                };
            });

        res.set('Cache-Control', 'no-store');
        res.json({ success: true, data });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};
