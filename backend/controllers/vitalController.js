// Health readings the patient writes down: blood pressure, heart rate and blood sugar.
// Always the signed-in person, or the family member they are acting for.
const { isValidObjectId } = require('mongoose');
const Vital = require('../models/Vital');

const LIMITS = {
    systolic: [50, 260],
    diastolic: [30, 160],
    heartRate: [30, 220],
    glucose: [20, 600]
};
const TIMINGS = ['fasting', 'after-meal', 'random'];
const PERIODS = [7, 30, 90];
const MAX_READINGS = 2000;
const DAY = 24 * 60 * 60 * 1000;

const empty = (value) => value === undefined || value === null || value === '';

// A whole number inside its limits, nothing, or a message
const whole = (value, key, label) => {
    if (empty(value)) return {};
    const number = Number(value);
    const [low, high] = LIMITS[key];
    if (!Number.isFinite(number) || !Number.isInteger(number) || number < low || number > high) {
        return { problem: `${label} must be a whole number between ${low} and ${high}` };
    }
    return { value: number };
};

const view = (reading) => ({
    id: reading._id,
    systolic: reading.systolic ?? null,
    diastolic: reading.diastolic ?? null,
    heartRate: reading.heartRate ?? null,
    glucose: reading.glucose ?? null,
    glucoseTiming: reading.glucoseTiming || null,
    takenAt: reading.takenAt,
    note: reading.note || ''
});

const average = (list) => (list.length ? Math.round(list.reduce((sum, n) => sum + n, 0) / list.length) : null);

// Latest value and average over the shown period, for each kind of reading
const summarize = (readings) => {
    const newestFirst = [...readings].sort((a, b) => new Date(b.takenAt) - new Date(a.takenAt));
    const latest = (pick) => newestFirst.find((r) => pick(r) !== null && pick(r) !== undefined);
    const bp = latest((r) => r.systolic);
    const hr = latest((r) => r.heartRate);
    const gl = latest((r) => r.glucose);
    const values = (key) => readings.map((r) => r[key]).filter((n) => typeof n === 'number');

    return {
        count: readings.length,
        bloodPressure: {
            latest: bp ? { systolic: bp.systolic, diastolic: bp.diastolic, takenAt: bp.takenAt } : null,
            avgSystolic: average(values('systolic')),
            avgDiastolic: average(values('diastolic'))
        },
        heartRate: { latest: hr ? { value: hr.heartRate, takenAt: hr.takenAt } : null, avg: average(values('heartRate')) },
        glucose: { latest: gl ? { value: gl.glucose, timing: gl.glucoseTiming || null, takenAt: gl.takenAt } : null, avg: average(values('glucose')) }
    };
};

const fail = (res, error) => {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
};

exports.summarize = summarize;
exports.view = view;

// @route GET /api/vitals?days=7|30|90  (patient)
exports.list = async (req, res) => {
    try {
        const requested = Number(req.query.days);
        const days = PERIODS.includes(requested) ? requested : 7;
        const since = new Date(Date.now() - days * DAY);

        const rows = await Vital.find({ patient: req.user._id, takenAt: { $gte: since } })
            .sort({ takenAt: -1 }).limit(500).lean();
        const readings = rows.map(view);

        res.set('Cache-Control', 'no-store');
        res.json({ success: true, data: { days, readings, summary: summarize(readings) } });
    } catch (error) {
        fail(res, error);
    }
};

// @route POST /api/vitals  (patient)
exports.add = async (req, res) => {
    try {
        const body = req.body || {};
        const fields = { patient: req.user._id };

        for (const [key, label] of [['systolic', 'Upper blood pressure'], ['diastolic', 'Lower blood pressure'], ['heartRate', 'Heart rate'], ['glucose', 'Blood sugar']]) {
            const { value, problem } = whole(body[key], key, label);
            if (problem) return res.status(400).json({ success: false, message: problem });
            if (value !== undefined) fields[key] = value;
        }

        if ((fields.systolic === undefined) !== (fields.diastolic === undefined)) {
            return res.status(400).json({ success: false, message: 'Enter both blood pressure numbers' });
        }
        if (fields.systolic !== undefined && fields.systolic <= fields.diastolic) {
            return res.status(400).json({ success: false, message: 'The upper blood pressure must be higher than the lower one' });
        }
        if (fields.systolic === undefined && fields.heartRate === undefined && fields.glucose === undefined) {
            return res.status(400).json({ success: false, message: 'Enter at least one reading' });
        }

        if (fields.glucose !== undefined) {
            if (!empty(body.glucoseTiming)) {
                if (!TIMINGS.includes(body.glucoseTiming)) return res.status(400).json({ success: false, message: 'Choose when the sugar was checked' });
                fields.glucoseTiming = body.glucoseTiming;
            }
        }

        let takenAt = new Date();
        if (!empty(body.takenAt)) {
            takenAt = new Date(body.takenAt);
            if (Number.isNaN(takenAt.getTime())) return res.status(400).json({ success: false, message: 'Enter a valid date and time' });
            if (takenAt.getTime() > Date.now() + 5 * 60 * 1000) return res.status(400).json({ success: false, message: 'The time cannot be in the future' });
            if (takenAt.getTime() < Date.now() - 365 * DAY) return res.status(400).json({ success: false, message: 'Readings older than a year cannot be added' });
        }
        fields.takenAt = takenAt;

        const note = String(body.note ?? '').trim().slice(0, 200);
        if (note) fields.note = note;

        if (await Vital.countDocuments({ patient: req.user._id }) >= MAX_READINGS) {
            return res.status(400).json({ success: false, message: 'You have reached the limit of saved readings. Delete some old ones first.' });
        }

        const reading = await Vital.create(fields);
        res.status(201).json({ success: true, data: view(reading) });
    } catch (error) {
        fail(res, error);
    }
};

// @route DELETE /api/vitals/:id  (patient)
exports.remove = async (req, res) => {
    try {
        const removed = isValidObjectId(req.params.id)
            && await Vital.findOneAndDelete({ _id: req.params.id, patient: req.user._id });
        if (!removed) return res.status(404).json({ success: false, message: 'Reading not found' });
        res.json({ success: true });
    } catch (error) {
        fail(res, error);
    }
};
