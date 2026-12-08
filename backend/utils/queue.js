// The token queue: handing out numbers, reading a day's queue, and the alerts.
const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const DoctorQueue = require('../models/DoctorQueue');
const QueueActivity = require('../models/QueueActivity');
const User = require('../models/User');
const { dayOf, today, readableDate, readableTime } = require('./clinicTime');
const { notifyPatient } = require('./patientNotify');
const { publishQueue } = require('./realtime');

const OPEN = ['pending', 'scheduled']; // appointment statuses that still need a visit
const ACTIVE = ['called', 'serving'];
const ALERT_MINUTES = 15;

const label = (number) => String(number).padStart(3, '0');

// What an appointment means for the queue
const stateOf = (appointment) => {
    if (appointment.status === 'cancelled') return 'cancelled';
    if (appointment.status === 'completed') return 'completed';
    if (appointment.status === 'no-show') return 'no_show';
    return appointment.token?.state || 'waiting';
};

// The next number for a doctor's day. The database adds one in a single step, so
// bookings arriving at the same moment still get different numbers.
const allocateNumber = async (doctor, day) => {
    for (let attempt = 1; ; attempt += 1) {
        try {
            const queue = await DoctorQueue.findOneAndUpdate(
                { doctor, day },
                { $inc: { lastToken: 1 } },
                { new: true, upsert: true, setDefaultsOnInsert: true }
            );
            return queue.lastToken;
        } catch (error) {
            // Two first-bookings of a day can both try to create the counter
            if (error.code !== 11000 || attempt >= 5) throw error;
        }
    }
};

const newToken = async (doctor, appointmentDate) => {
    const day = dayOf(appointmentDate);
    const number = await allocateNumber(doctor, day);
    return { number, day, position: number, state: 'waiting' };
};

// Changes to one queue are made one at a time
const locks = new Map();
const withLock = (key, task) => {
    const run = (locks.get(key) || Promise.resolve()).then(task);
    const settled = run.catch(() => {});
    locks.set(key, settled);
    settled.then(() => { if (locks.get(key) === settled) locks.delete(key); });
    return run;
};

// Typical consultation length, learnt from this doctor's finished visits
const averageMinutes = async (doctorId) => {
    const usual = Number(process.env.CONSULT_MINUTES) || 15;
    const recent = await Appointment.find({ doctor: doctorId, status: 'completed', 'token.startedAt': { $ne: null }, 'token.finishedAt': { $ne: null } })
        .sort({ 'token.finishedAt': -1 })
        .limit(20)
        .select('token.startedAt token.finishedAt')
        .lean();
    if (recent.length < 3) return usual;
    const total = recent.reduce((sum, a) => sum + (a.token.finishedAt - a.token.startedAt) / 60000, 0);
    return Math.min(45, Math.max(5, Math.round(total / recent.length)));
};

// One doctor's queue for one day, in calling order, with waiting estimates
const snapshot = async (doctorId, day) => {
    const [rows, queue, average] = await Promise.all([
        Appointment.find({ doctor: doctorId, 'token.day': day })
            .populate('patient', 'name email phone age gender')
            .lean(),
        DoctorQueue.findOne({ doctor: doctorId, day }).lean(),
        averageMinutes(doctorId)
    ]);

    const items = rows
        .filter((row) => row.patient) // accounts removed by an admin leave the queue
        .map((row) => ({ ...row, state: stateOf(row) }))
        .sort((a, b) => a.token.position - b.token.position || a.token.number - b.token.number);

    const current = items.find((item) => ACTIVE.includes(item.state)) || null;
    const waiting = items.filter((item) => item.state === 'waiting');
    const isToday = day === today();
    const started = items.some((item) => item.token.calledAt);

    let remaining = 0;
    if (current) {
        const spent = current.token.startedAt ? (Date.now() - current.token.startedAt) / 60000 : 0;
        remaining = Math.max(2, average - spent);
    }

    waiting.forEach((item, index) => {
        item.ahead = index + (current ? 1 : 0);
        if (!isToday) {
            item.waitMinutes = null;
            return;
        }
        const fromQueue = remaining + index * average;
        // Before the first call, nobody is expected earlier than their booked time
        const untilBooked = (new Date(item.appointmentDate) - Date.now()) / 60000;
        item.waitMinutes = Math.round(started ? fromQueue : Math.max(fromQueue, untilBooked, 0));
    });

    return { items, current, waiting, next: waiting[0] || null, paused: Boolean(queue?.paused), average, isToday };
};

// The status shown to a patient
const patientStatus = (item, queue) => {
    if (item.state === 'called') return 'your_turn';
    if (item.state === 'serving') return 'in_progress';
    if (item.state !== 'waiting') return item.state; // completed, cancelled, no_show
    if (!queue.isToday) return 'confirmed';
    return !queue.paused && item.waitMinutes <= ALERT_MINUTES ? 'approaching' : 'waiting';
};

const visitLines = (appointment, doctorName) => [
    ['Doctor', `Dr. ${doctorName}`],
    ['Date', readableDate(appointment.appointmentDate)],
    ['Expected time', readableTime(appointment.appointmentDate)],
    ['Token number', label(appointment.token.number)]
];

// Booking confirmation, and the same details again after a change
const sendBookingNotice = async (appointmentId, heading = 'Appointment confirmed') => {
    const appointment = await Appointment.findById(appointmentId)
        .populate('patient', 'name email phone')
        .populate('doctor', 'name')
        .lean();
    if (!appointment?.patient || !appointment.doctor) return;
    const lines = visitLines(appointment, appointment.doctor.name);
    await notifyPatient(appointment.patient, {
        title: `${heading}: Token ${label(appointment.token.number)}`,
        message: `${appointment.patient.name}, your appointment with Dr. ${appointment.doctor.name} is on ${readableDate(appointment.appointmentDate)} at ${readableTime(appointment.appointmentDate)}. Your token number is ${label(appointment.token.number)}.`,
        type: 'success',
        lines
    });
};

// Sends an alert only if this call is the one that marks it as sent
const sendOnce = async (item, kind, notice) => {
    const field = `token.alerts.${kind}`;
    const claimed = await Appointment.updateOne(
        { _id: item._id, [field]: null, status: { $in: OPEN } },
        { $set: { [field]: new Date() } }
    );
    if (claimed.modifiedCount) await notifyPatient(item.patient, notice);
};

const sendTurnAlert = (item) => sendOnce(item, 'turn', {
    title: `Token ${label(item.token.number)}: it is your turn`,
    message: 'Your token number is now active. Please proceed for your consultation.',
    type: 'success'
});

// "About 15 minutes to go" for today's queue
const sendApproachingAlerts = async (doctorId, day) => {
    if (day !== today()) return;
    const queue = await snapshot(doctorId, day);
    if (queue.paused) return;
    for (const item of queue.waiting) {
        if (item.waitMinutes <= ALERT_MINUTES && !item.token.alerts?.approaching) {
            await sendOnce(item, 'approaching', {
                title: `Token ${label(item.token.number)} is approaching`,
                message: 'Your token number is approaching. Your turn is expected in approximately 15 minutes. Please be ready.',
                type: 'warning'
            });
        }
    }
};

// Call after any change to a queue: refreshes open screens and due alerts.
// A problem here is logged and never fails the change that was already saved.
const queueChanged = async (doctorId, day, extraPatients = []) => {
    if (!day) return;
    try {
        const patients = await Appointment.find({ doctor: doctorId, 'token.day': day }).distinct('patient');
        publishQueue(doctorId, [...patients, ...extraPatients]);
        await sendApproachingAlerts(doctorId, day);
    } catch (error) {
        console.error('Queue refresh failed:', error.message);
    }
};

const record = async (actor, action, appointment, detail = '') => {
    try {
        await QueueActivity.create({
            appointment: appointment?._id,
            doctor: appointment?.doctor?._id || appointment?.doctor,
            day: appointment?.token?.day,
            token: appointment?.token?.number,
            action,
            detail,
            actor: actor._id,
            actorName: actor.name,
            actorRole: actor.role
        });
    } catch (error) {
        console.error('Could not write queue activity:', error.message);
    }
};

// Keeps the token right after an appointment was edited anywhere. `before` is
// the appointment as it was. A new day or doctor means a new place in a new queue.
const afterEdit = async (before, appointmentId) => {
    const after = await Appointment.findById(appointmentId).lean();
    if (!after) return;

    const doctorChanged = String(before.doctor?._id || before.doctor) !== String(after.doctor);
    const dayChanged = dayOf(before.appointmentDate) !== dayOf(after.appointmentDate);
    const timeChanged = new Date(before.appointmentDate).getTime() !== after.appointmentDate.getTime();
    const reopened = !OPEN.includes(before.status) && OPEN.includes(after.status);
    const open = OPEN.includes(after.status);

    if (open && (doctorChanged || dayChanged || !after.token?.number)) {
        const token = await newToken(after.doctor, after.appointmentDate);
        await Appointment.updateOne({ _id: after._id }, { $set: { token } });
        await sendBookingNotice(after._id, 'Appointment updated');
    } else if (reopened) {
        await Appointment.updateOne({ _id: after._id }, {
            $set: { 'token.state': 'waiting' },
            $unset: { 'token.calledAt': '', 'token.startedAt': '', 'token.finishedAt': '', 'token.alerts': '' }
        });
    } else if (open && timeChanged) {
        await Appointment.updateOne({ _id: after._id }, { $unset: { 'token.alerts.approaching': '' } });
    }

    const current = await Appointment.findById(appointmentId).select('doctor patient token.day').lean();
    await queueChanged(current.doctor, current.token?.day, [current.patient]);
    if (before.token?.day && (doctorChanged || dayChanged)) {
        await queueChanged(before.doctor?._id || before.doctor, before.token.day, [current.patient]);
    }
};

// Gives tokens to upcoming appointments that have none (booked before this feature)
const assignMissingTokens = async () => {
    const since = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const missing = await Appointment.find({ 'token.number': null, status: { $in: OPEN }, appointmentDate: { $gte: since } })
        .sort({ createdAt: 1 })
        .select('doctor appointmentDate')
        .lean();
    for (const appointment of missing) {
        if (dayOf(appointment.appointmentDate) < today()) continue;
        const token = await newToken(appointment.doctor, appointment.appointmentDate);
        await Appointment.updateOne({ _id: appointment._id, 'token.number': null }, { $set: { token } });
    }
};

const tick = async () => {
    await assignMissingTokens();
    const doctors = await Appointment.distinct('doctor', {
        'token.day': today(), status: { $in: OPEN }, 'token.state': 'waiting', 'token.alerts.approaching': null
    });
    for (const doctor of doctors) await sendApproachingAlerts(doctor, today());
};

// Checks the queues twice a minute while the server is running
const startQueueWatcher = () => {
    const begin = async () => {
        await Promise.all([DoctorQueue.init(), Appointment.init(), User.init()]);
        let busy = false;
        const run = async () => {
            if (busy || mongoose.connection.readyState !== 1) return;
            busy = true;
            try {
                await tick();
            } catch (error) {
                console.error('Queue check failed:', error.message);
            } finally {
                busy = false;
            }
        };
        await run();
        setInterval(run, Number(process.env.QUEUE_TICK_MS) || 30 * 1000).unref();
    };
    const start = () => begin().catch((error) => console.error('Queue watcher did not start:', error.message));
    if (mongoose.connection.readyState === 1) start();
    else mongoose.connection.once('open', start);
};

module.exports = {
    OPEN, ACTIVE, label, stateOf, newToken, withLock, snapshot, patientStatus,
    sendBookingNotice, sendTurnAlert, queueChanged, record, afterEdit, startQueueWatcher
};
