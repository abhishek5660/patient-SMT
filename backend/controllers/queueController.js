const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const DoctorQueue = require('../models/DoctorQueue');
const QueueActivity = require('../models/QueueActivity');
const User = require('../models/User');
const Vital = require('../models/Vital');
const Prescription = require('../models/Prescription');
const { summarize, view: vitalView } = require('./vitalController');
const queue = require('../utils/queue');
const { dayOf, today, readableDate, readableTime } = require('../utils/clinicTime');
const { notifyPatient, NOTIFY_FIELDS } = require('../utils/patientNotify');

const { OPEN, label, stateOf } = queue;

class Refused extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

// Wraps a handler so refusals become clear messages
const handle = (task) => async (req, res) => {
    try {
        const data = await task(req);
        res.status(200).json({ success: true, data });
    } catch (error) {
        if (error instanceof Refused) return res.status(error.status).json({ success: false, message: error.message });
        if (error.code === 11000) return res.status(409).json({ success: false, message: 'That token number is already used in this queue' });
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

const validDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
const isId = (value) => /^[a-f\d]{24}$/i.test(String(value || ''));

// ---------- What each role can see ----------

const row = (item) => ({
    id: item._id,
    token: item.token?.number ?? null,
    day: item.token?.day || dayOf(item.appointmentDate),
    appointmentDate: item.appointmentDate,
    reason: item.reason,
    notes: item.notes,
    status: item.status,
    mode: item.mode || 'in_person',
    state: item.state || stateOf(item),
    skipped: Boolean(item.token?.skippedAt),
    ahead: item.ahead ?? null,
    waitMinutes: item.waitMinutes ?? null,
    calledAt: item.token?.calledAt || null,
    startedAt: item.token?.startedAt || null,
    patient: item.patient && {
        id: item.patient._id, name: item.patient.name, age: item.patient.age,
        gender: item.patient.gender, phone: item.patient.phone
    },
    doctor: item.doctor?.name ? { id: item.doctor._id, name: item.doctor.name, specialization: item.doctor.specialization } : undefined
});

const queueSummary = (snap) => ({
    paused: snap.paused,
    averageMinutes: snap.average,
    current: snap.current ? row(snap.current) : null,
    next: snap.next ? row(snap.next) : null,
    waiting: snap.waiting.length,
    completed: snap.items.filter((i) => i.state === 'completed').length,
    noShow: snap.items.filter((i) => i.state === 'no_show').length,
    cancelled: snap.items.filter((i) => i.state === 'cancelled').length,
    total: snap.items.length
});

// @route GET /api/queue/mine  (patient): own visits only, plus the number being served
exports.getMyQueue = handle(async (req) => {
    const mine = await Appointment.find({ patient: req.user._id, 'token.day': { $gte: today() } })
        .populate('doctor', 'name specialization')
        .sort({ appointmentDate: 1 })
        .lean();

    const snapshots = new Map();
    const visits = [];
    for (const appointment of mine) {
        if (!appointment.doctor) continue;
        const key = `${appointment.doctor._id}|${appointment.token.day}`;
        if (!snapshots.has(key)) snapshots.set(key, await queue.snapshot(appointment.doctor._id, appointment.token.day));
        const snap = snapshots.get(key);
        const item = snap.items.find((i) => String(i._id) === String(appointment._id));
        if (!item) continue;
        visits.push({
            id: appointment._id,
            token: appointment.token.number,
            day: appointment.token.day,
            appointmentDate: appointment.appointmentDate,
            doctor: { name: appointment.doctor.name, specialization: appointment.doctor.specialization },
            reason: appointment.reason,
            mode: appointment.mode || 'in_person',
            status: queue.patientStatus(item, snap),
            nowServing: snap.current?.token.number ?? null,
            ahead: item.state === 'waiting' ? item.ahead : 0,
            waitMinutes: item.state === 'waiting' ? item.waitMinutes : null,
            paused: snap.paused
        });
    }
    return { today: today(), visits };
});

// @route GET /api/queue/doctor?date=YYYY-MM-DD  (doctor): own queue
exports.getDoctorQueue = handle(async (req) => {
    const day = validDay(req.query.date) ? req.query.date : today();
    const snap = await queue.snapshot(req.user._id, day);
    return { day, today: today(), ...queueSummary(snap), items: snap.items.map(row) };
});

// @route GET /api/queue/appointments/:id/summary  (doctor)
// What the doctor needs before the visit: the patient's own readings from the last week,
// medicines from recent prescriptions, allergies. Only for the doctor the patient booked
// with, and only for recent or coming visits.
const SUMMARY_DAYS = 7;
exports.getSummary = handle(async (req) => {
    const appointment = isId(req.params.id) && await Appointment.findById(req.params.id).select('patient doctor appointmentDate reason status').lean();
    if (!appointment || String(appointment.doctor) !== req.user.id || appointment.status === 'cancelled') {
        throw new Refused(404, 'Appointment not found');
    }
    if (new Date(appointment.appointmentDate).getTime() < Date.now() - SUMMARY_DAYS * 24 * 60 * 60 * 1000) {
        throw new Refused(403, 'The health summary is only shown for recent and coming visits');
    }

    const patient = await User.findById(appointment.patient).select('name age gender allergies medicalConditions').lean();
    if (!patient) throw new Refused(409, 'This patient account no longer exists');

    const since = new Date(Date.now() - SUMMARY_DAYS * 24 * 60 * 60 * 1000);
    const readings = (await Vital.find({ patient: appointment.patient, takenAt: { $gte: since } }).sort({ takenAt: -1 }).limit(100).lean()).map(vitalView);

    const scripts = await Prescription.find({ patient: appointment.patient }).sort({ date: -1 }).limit(2).populate('doctor', 'name').lean();
    const medicines = scripts.flatMap((script) => script.medicines.map((m) => ({
        name: m.name, dosage: m.dosage, frequency: m.frequency, duration: m.duration, date: script.date, doctor: script.doctor?.name || ''
    }))).slice(0, 12);

    return {
        reason: appointment.reason,
        patient: { name: patient.name, age: patient.age, gender: patient.gender, allergies: patient.allergies || '', conditions: patient.medicalConditions || '' },
        days: SUMMARY_DAYS,
        vitals: { summary: summarize(readings), latest: readings.slice(0, 5) },
        medicines
    };
});

// @route GET /api/queue/admin?date=&doctor=&status=&q=  (admin)
exports.getAdminQueue = handle(async (req) => {
    const date = req.query.date === 'upcoming' || validDay(req.query.date) ? req.query.date : today();
    const doctorId = isId(req.query.doctor) ? req.query.doctor : null;
    const search = String(req.query.q || '').trim().toLowerCase().replace(/^apt-/, '');

    const [todays, upcomingCount, doctors] = await Promise.all([
        Appointment.find({ 'token.day': today() }).populate('patient', 'name').populate('doctor', 'name').lean(),
        Appointment.countDocuments({ 'token.day': { $gt: today() }, status: { $in: OPEN } }),
        User.find({ role: 'doctor' }).select('name specialization').sort({ name: 1 }).lean()
    ]);

    // Queue cards for the chosen day
    const day = date === 'upcoming' ? today() : date;
    const withVisits = await Appointment.distinct('doctor', { 'token.day': day });
    const wanted = new Set(withVisits.map(String));
    const queues = [];
    const live = new Map();
    for (const doctor of doctors) {
        if (!wanted.has(String(doctor._id))) continue;
        const snap = await queue.snapshot(doctor._id, day);
        snap.items.forEach((item) => live.set(String(item._id), item));
        queues.push({ doctor: { id: doctor._id, name: doctor.name, specialization: doctor.specialization }, ...queueSummary(snap) });
    }

    // The table: the chosen day or everything upcoming. A full ID searches all days.
    const filter = isId(search) ? { _id: search }
        : { 'token.day': date === 'upcoming' ? { $gt: today() } : date };
    if (doctorId && !isId(search)) filter.doctor = doctorId;
    const found = await Appointment.find(filter)
        .populate('patient', 'name age gender phone')
        .populate('doctor', 'name specialization')
        .sort({ 'token.day': 1, doctor: 1, 'token.position': 1 })
        .limit(500)
        .lean();

    let items = found.filter((a) => a.patient).map((a) => {
        const now = live.get(String(a._id));
        return row({ ...a, state: stateOf(a), ahead: now?.ahead, waitMinutes: now?.waitMinutes });
    });
    if (req.query.status && req.query.status !== 'all') items = items.filter((i) => i.state === req.query.status);
    if (search && !isId(search)) {
        const asNumber = /^\d{1,4}$/.test(search) ? Number(search) : null;
        items = items.filter((i) => i.patient.name.toLowerCase().includes(search)
            || (asNumber !== null && i.token === asNumber)
            || String(i.id).toLowerCase().endsWith(search));
    }

    const states = todays.filter((a) => a.patient).map((a) => ({ ...a, state: stateOf(a) }));
    const count = (...names) => states.filter((a) => names.includes(a.state)).length;
    // Waiting time: how long after the booked time (or after booking, for
    // same-day walk-ins) each patient was called
    const waits = states.filter((a) => a.token?.calledAt).map((a) =>
        Math.max(0, (a.token.calledAt - Math.max(a.appointmentDate, a.createdAt)) / 60000));

    return {
        day: date,
        today: today(),
        stats: {
            total: states.length,
            waiting: count('waiting'),
            inProgress: count('called', 'serving'),
            completed: count('completed'),
            cancelled: count('cancelled'),
            noShow: count('no_show'),
            upcoming: upcomingCount,
            averageWait: waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : null
        },
        doctors: doctors.map((d) => ({ id: d._id, name: d.name, specialization: d.specialization })),
        queues,
        items
    };
});

// @route GET /api/queue/admin/log  (admin)
exports.getActivity = handle(async () => {
    const entries = await QueueActivity.find()
        .sort({ at: -1 })
        .limit(100)
        .populate('doctor', 'name')
        .lean();
    return entries.map((e) => ({
        id: e._id, at: e.at, action: e.action, detail: e.detail, token: e.token, day: e.day,
        actorName: e.actorName, actorRole: e.actorRole, doctorName: e.doctor?.name
    }));
});

// ---------- Changes ----------

// The appointment being changed; doctors may only touch their own queue
const find = async (req) => {
    const appointment = isId(req.params.id) && await Appointment.findById(req.params.id).populate('patient', NOTIFY_FIELDS);
    if (!appointment || (req.user.role === 'doctor' && String(appointment.doctor) !== req.user.id)) {
        throw new Refused(404, 'Appointment not found');
    }
    if (!appointment.patient) throw new Refused(409, 'This patient account no longer exists');
    if (!appointment.token?.number) throw new Refused(409, 'This appointment has no token yet');
    return appointment;
};

const set = (appointment, changes, unset) => Appointment.updateOne(
    { _id: appointment._id },
    { $set: changes, ...(unset ? { $unset: Object.fromEntries(unset.map((k) => [k, ''])) } : {}) }
);

const callPatient = async (item) => {
    await set(item, { 'token.state': 'called', 'token.calledAt': new Date() }, ['token.alerts.turn', 'token.startedAt']);
    await queue.sendTurnAlert(item);
};

const requireToday = (appointment) => {
    if (appointment.token.day !== today()) throw new Refused(409, 'This can only be done on the day of the appointment');
};

const requireOpen = (appointment) => {
    if (!OPEN.includes(appointment.status)) throw new Refused(409, `This appointment is already ${appointment.status}`);
};

const requireFree = (snap, appointment) => {
    if (snap.current && String(snap.current._id) !== String(appointment?._id)) {
        throw new Refused(409, `Token ${label(snap.current.token.number)} is still with the doctor. Complete it or mark it absent first.`);
    }
};

// @route POST /api/queue/call-next  (doctor: own queue; admin: any)
exports.callNext = handle(async (req) => {
    const doctorId = req.user.role === 'doctor' ? req.user.id : req.body.doctorId;
    if (!isId(doctorId)) throw new Refused(400, 'Choose a doctor');
    const day = today();

    return queue.withLock(`${doctorId}|${day}`, async () => {
        const snap = await queue.snapshot(doctorId, day);
        if (snap.paused) throw new Refused(409, 'This queue is paused. Resume it before calling patients.');
        requireFree(snap);
        if (!snap.next) throw new Refused(409, 'No patients are waiting');
        await callPatient(snap.next);
        await queue.record(req.user, 'called', snap.next);
        await queue.queueChanged(doctorId, day);
        return { token: snap.next.token.number, patient: snap.next.patient.name };
    });
});

const actions = {
    start: async (appointment) => {
        requireToday(appointment);
        requireOpen(appointment);
        if (appointment.token.state === 'serving') throw new Refused(409, 'The consultation has already started');
        const snap = await queue.snapshot(appointment.doctor, appointment.token.day);
        requireFree(snap, appointment);
        const now = new Date();
        await set(appointment, { 'token.state': 'serving', 'token.startedAt': now, 'token.calledAt': appointment.token.calledAt || now });
        return 'started';
    },
    complete: async (appointment, req) => {
        requireOpen(appointment);
        if (req.user.role === 'doctor' && !['called', 'serving'].includes(appointment.token.state)) {
            throw new Refused(409, 'Call the patient before marking the checkup completed');
        }
        if (appointment.token.day > today()) throw new Refused(409, 'This appointment is on a later day');
        await set(appointment, { status: 'completed', 'token.finishedAt': new Date() });
        return 'completed';
    },
    absent: async (appointment) => {
        requireOpen(appointment);
        if (appointment.token.day > today()) throw new Refused(409, 'This appointment is on a later day');
        await set(appointment, { status: 'no-show' });
        await notifyPatient(appointment.patient, { key: 'absent', params: { token: appointment.token.number }, type: 'warning' });
        return 'marked absent';
    },
    // Admin only below (see the routes)
    skip: async (appointment) => {
        requireOpen(appointment);
        if (appointment.token.state === 'serving') throw new Refused(409, 'This consultation is already in progress');
        const last = await Appointment.findOne({ doctor: appointment.doctor, 'token.day': appointment.token.day })
            .sort({ 'token.position': -1 }).select('token.position').lean();
        await set(appointment,
            { 'token.state': 'waiting', 'token.position': Math.floor(last.token.position) + 1, 'token.skippedAt': new Date() },
            ['token.calledAt', 'token.alerts']);
        return 'skipped';
    },
    // Brings a patient back: calls them now, or puts them next if someone is inside
    recall: async (appointment) => {
        requireToday(appointment);
        if (['cancelled', 'completed'].includes(appointment.status)) throw new Refused(409, `This appointment is already ${appointment.status}`);
        if (appointment.token.state === 'serving' && appointment.status !== 'no-show') throw new Refused(409, 'This consultation is already in progress');
        const snap = await queue.snapshot(appointment.doctor, appointment.token.day);
        const busy = snap.current && String(snap.current._id) !== String(appointment._id);
        const status = appointment.status === 'no-show' ? 'scheduled' : appointment.status;
        const front = Math.min(appointment.token.position, ...snap.waiting.map((i) => i.token.position - 0.5));
        await set(appointment, { status, 'token.state': 'waiting', 'token.position': front }, ['token.skippedAt']);
        if (busy || snap.paused) return 'recalled to the front of the queue';
        appointment.status = status;
        await callPatient(appointment);
        return 'recalled and called in';
    },
    cancel: async (appointment) => {
        requireOpen(appointment);
        await set(appointment, { status: 'cancelled' });
        await notifyPatient(appointment.patient, { key: 'cancelled', params: { when: appointment.appointmentDate }, type: 'warning' });
        return 'cancelled';
    }
};

// @route POST /api/queue/appointments/:id/:action
exports.act = (name) => handle(async (req) => {
    const first = await find(req);
    return queue.withLock(`${first.doctor}|${first.token.day}`, async () => {
        const appointment = await find(req); // read again now that it is our turn
        const result = await actions[name](appointment, req);
        await queue.record(req.user, result, appointment);
        await queue.queueChanged(appointment.doctor, appointment.token.day);
        return { result };
    });
});

// @route PUT /api/queue/appointments/:id  (admin): correct date, doctor, details or token
exports.editAppointment = handle(async (req) => {
    const appointment = await find(req);
    const before = appointment.toObject();
    const { appointmentDate, doctorId, reason, notes, tokenNumber, newToken } = req.body;
    const changes = {};
    const described = [];

    if (appointmentDate !== undefined) {
        const date = new Date(appointmentDate);
        if (Number.isNaN(date.getTime())) throw new Refused(400, 'Enter a valid date and time');
        if (date.getTime() !== appointment.appointmentDate.getTime()) {
            changes.appointmentDate = date;
            described.push(`time ${readableDate(before.appointmentDate)} ${readableTime(before.appointmentDate)} → ${readableDate(date)} ${readableTime(date)}`);
        }
    }
    if (doctorId !== undefined && String(doctorId) !== String(appointment.doctor)) {
        const doctor = isId(doctorId) && await User.findOne({ _id: doctorId, role: 'doctor' });
        if (!doctor) throw new Refused(400, 'Doctor not found');
        changes.doctor = doctor._id;
        described.push(`doctor → Dr. ${doctor.name}`);
    }
    if (reason !== undefined && reason !== appointment.reason) {
        if (!String(reason).trim()) throw new Refused(400, 'Reason cannot be empty');
        changes.reason = String(reason).trim();
        described.push('reason updated');
    }
    if (notes !== undefined && notes !== (appointment.notes || '')) {
        changes.notes = String(notes);
        described.push('notes updated');
    }

    if (changes.doctor || changes.appointmentDate) requireOpen(appointment);

    const moves = changes.doctor || (changes.appointmentDate && dayOf(changes.appointmentDate) !== appointment.token.day);
    const wanted = tokenNumber === undefined || tokenNumber === '' ? null : Number(tokenNumber);
    if (wanted !== null && (!Number.isInteger(wanted) || wanted < 1 || wanted > 9999)) throw new Refused(400, 'Token must be a number from 1 to 9999');

    if (Object.keys(changes).length) {
        await Appointment.updateOne({ _id: appointment._id }, { $set: changes }, { runValidators: true });
        await queue.afterEdit(before, appointment._id);
    }

    // A chosen or freshly generated token, in whichever queue it now belongs to
    const now = await Appointment.findById(appointment._id).lean();
    const reassign = newToken === true || (!moves && wanted !== null && wanted !== now.token.number)
        || (moves && wanted !== null && wanted !== appointment.token.number);
    if (reassign) {
        await queue.withLock(`${now.doctor}|${now.token.day}`, async () => {
            const number = newToken === true
                ? (await queue.newToken(now.doctor, now.appointmentDate)).number
                : wanted;
            const taken = await Appointment.exists({ _id: { $ne: now._id }, doctor: now.doctor, 'token.day': now.token.day, 'token.number': number });
            if (taken) throw new Refused(409, `Token ${label(number)} is already used in this queue`);
            await set(now, { 'token.number': number, 'token.position': number });
            await DoctorQueue.updateOne({ doctor: now.doctor, day: now.token.day }, { $max: { lastToken: number } }, { upsert: true });
            described.push(`token ${label(now.token.number)} → ${label(number)}`);
        });
        await queue.sendBookingNotice(now._id, 'token');
    }

    if (!described.length) throw new Refused(400, 'Nothing was changed');
    const saved = await Appointment.findById(appointment._id).lean();
    await queue.record(req.user, 'edited', saved, described.join('; '));
    await queue.queueChanged(saved.doctor, saved.token.day);
    return { token: saved.token.number };
});

// @route POST /api/queue/pause  (admin)
exports.setPaused = handle(async (req) => {
    const { doctorId, paused } = req.body;
    if (!isId(doctorId) || !mongoose.isValidObjectId(doctorId) || typeof paused !== 'boolean') {
        throw new Refused(400, 'Choose a doctor');
    }
    const doctor = await User.findOne({ _id: doctorId, role: 'doctor' });
    if (!doctor) throw new Refused(404, 'Doctor not found');
    const day = today();
    await DoctorQueue.updateOne({ doctor: doctorId, day }, { $set: { paused } }, { upsert: true });
    await queue.record(req.user, paused ? 'queue paused' : 'queue resumed', { doctor: doctor._id, token: { day } }, `Dr. ${doctor.name}`);
    await queue.queueChanged(doctor._id, day);
    return { paused };
});
