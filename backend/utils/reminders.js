// Medicine and follow-up reminders, worked out from what the doctor wrote
const mongoose = require('mongoose');
const Prescription = require('../models/Prescription');
const Appointment = require('../models/Appointment');
const { dayOf, today } = require('./clinicTime');
const { clinicInstant, addDays } = require('./slots');
const { notifyPatient, NOTIFY_FIELDS } = require('./patientNotify');

const MORNING = '08:00';
const AFTERNOON = '14:00';
const NIGHT = '20:00';
const FOLLOW_UP_TIME = '09:00';
const LATE_LIMIT_MS = 2 * 60 * 60 * 1000; // a reminder older than this is not sent
const MAX_DAYS = 90;

// "1-0-1", "twice a day", "TDS"... -> times of day. Unknown or "as needed" -> none.
const timesFor = (frequency) => {
    const text = String(frequency || '').toLowerCase().trim();
    if (!text || /sos|as needed|when needed|prn/.test(text)) return [];

    const parts = text.match(/^\s*([\d.½]+)\s*-\s*([\d.½]+)\s*-\s*([\d.½]+)(?:\s*-\s*([\d.½]+))?/);
    if (parts) {
        const given = parts.slice(1).filter((p) => p !== undefined);
        const clock = given.length === 4 ? ['08:00', '13:00', '18:00', '22:00'] : [MORNING, AFTERNOON, NIGHT];
        return clock.filter((_, i) => given[i] !== '0');
    }
    if (/four|4\s*times|\bqid\b/.test(text)) return ['08:00', '13:00', '18:00', '22:00'];
    if (/thrice|three|3\s*times|\btds\b|\btid\b/.test(text)) return [MORNING, AFTERNOON, NIGHT];
    if (/twice|two times|2\s*times|\bbd\b|\bbid\b/.test(text)) return [MORNING, NIGHT];
    const named = [];
    if (/morning/.test(text)) named.push(MORNING);
    if (/afternoon|lunch|noon\b/.test(text)) named.push(AFTERNOON);
    if (/night|bed\s*time|evening|dinner|\bhs\b/.test(text)) named.push(NIGHT);
    if (named.length) return named;
    if (/once|one time|1\s*time|daily|\bod\b|every day/.test(text)) return ['09:00'];
    return [];
};

// "5 Days", "2 weeks", "1 month" or just "5" -> number of days (0 if unclear)
const daysFor = (duration) => {
    const found = String(duration || '').toLowerCase().match(/(\d+)\s*(day|week|month)?/);
    if (!found) return 0;
    const unit = { week: 7, month: 30 }[found[2]] || 1;
    return Math.min(MAX_DAYS, Number(found[1]) * unit);
};

// What to take and until when, for showing to the patient
const scheduleOf = (prescription) => {
    const start = dayOf(prescription.date);
    return prescription.medicines.map((medicine) => {
        const times = timesFor(medicine.frequency);
        const days = daysFor(medicine.duration);
        return { name: medicine.name, dosage: medicine.dosage, times, start, until: days && times.length ? addDays(start, days - 1) : null };
    });
};

// Marks a reminder as sent; true only for the one caller that did it
const claim = async (prescriptionId, key) => {
    const done = await Prescription.updateOne(
        { _id: prescriptionId, reminders: true, remindersSent: { $ne: key } },
        { $addToSet: { remindersSent: key } }
    );
    return done.modifiedCount === 1;
};

const isDue = (day, time, now) => {
    const at = clinicInstant(day, time).getTime();
    return now >= at && now - at < LATE_LIMIT_MS;
};

// ---- Reminders before a booked visit: the evening before, and about two hours before ----
const EVENING_BEFORE = '18:00';
const SOON_MS = 2 * 60 * 60 * 1000;
const OPEN_VISIT = ['pending', 'scheduled'];

// Marks one reminder as sent for the visit's current time; true only for the one caller that did it.
// A visit moved to another time has a different value, so it is reminded again for the new time.
const claimVisit = async (visit, kind) => {
    const done = await Appointment.updateOne(
        { _id: visit._id, status: { $in: OPEN_VISIT }, appointmentDate: visit.appointmentDate, [`visitReminders.${kind}`]: { $ne: visit.appointmentDate } },
        { $set: { [`visitReminders.${kind}`]: visit.appointmentDate } }
    );
    return done.modifiedCount === 1;
};

const visitTick = async (clock = Date.now()) => {
    const now = Number(clock); // a Date works too
    const day = dayOf(now);
    const tomorrow = addDays(day, 1);
    const visits = await Appointment.find({
        status: { $in: OPEN_VISIT },
        appointmentDate: { $gt: new Date(now), $lt: new Date(now + 48 * 60 * 60 * 1000) }
    }).populate('patient', NOTIFY_FIELDS).populate('doctor', 'name');

    for (const visit of visits) {
        const patient = visit.patient;
        if (!patient || !visit.doctor) continue;
        const visitDay = dayOf(visit.appointmentDate);
        const booked = new Date(visit.createdAt || 0).getTime();
        const params = { doctor: visit.doctor.name, when: visit.appointmentDate, token: visit.token?.number, video: visit.mode === 'video', name: patient.name };

        // Evening before: from 18:00 the day before, if the visit was booked earlier than that
        const evening = clinicInstant(addDays(visitDay, -1), EVENING_BEFORE).getTime();
        if (visitDay === tomorrow && now >= evening && now - evening < LATE_LIMIT_MS && booked < evening
            && await claimVisit(visit, 'evening')) {
            await notifyPatient(patient, { key: 'visitEvening', params, type: 'info' });
        }

        // About two hours before the visit, if it was booked earlier than that
        const soon = visit.appointmentDate.getTime() - SOON_MS;
        if (now >= soon && now - soon < LATE_LIMIT_MS && booked < soon && await claimVisit(visit, 'soon')) {
            await notifyPatient(patient, { key: 'visitSoon', params, type: 'info', email: false });
        }
    }
};

const tick = async (now = Date.now()) => {
    await visitTick(now);
    const day = dayOf(now);
    const prescriptions = await Prescription.find({
        reminders: true,
        $or: [
            { date: { $gte: new Date(now - (MAX_DAYS + 1) * 24 * 60 * 60 * 1000) } },
            { followUpDate: { $in: [day, addDays(day, 1)] } }
        ]
    }).populate('patient', NOTIFY_FIELDS).populate('doctor', 'name');

    for (const prescription of prescriptions) {
        const patient = prescription.patient;
        if (!patient) continue;

        const plan = scheduleOf(prescription).filter((m) => m.until && day >= m.start && day <= m.until);
        for (const time of [...new Set(plan.flatMap((m) => m.times))].sort()) {
            // Nothing for a time that had already passed when the prescription was written
            if (!isDue(day, time, now) || clinicInstant(day, time) < prescription.date) continue;
            if (!(await claim(prescription._id, `${day} ${time}`))) continue;
            const list = plan.filter((m) => m.times.includes(time)).map((m) => `${m.name} (${m.dosage})`).join(', ');
            await notifyPatient(patient, { key: 'medicine', params: { list }, type: 'info', email: false });
        }

        // The day before the last day of a medicine: one notice, so there is time to ask for more
        const ending = plan.filter((m) => m.until === addDays(day, 1));
        if (ending.length && isDue(day, FOLLOW_UP_TIME, now) && clinicInstant(day, FOLLOW_UP_TIME) >= prescription.date
            && await claim(prescription._id, `refill ${addDays(day, 1)}`)) {
            await notifyPatient(patient, { key: 'refill', params: { list: ending.map((m) => m.name).join(', ') }, type: 'warning', email: false });
        }

        const due = prescription.followUpDate;
        if (due && (due === day || due === addDays(day, 1)) && isDue(day, FOLLOW_UP_TIME, now)
            && await claim(prescription._id, `follow ${due} ${day}`)) {
            await notifyPatient(patient, {
                key: 'followup',
                params: { doctor: prescription.doctor?.name || '', when: clinicInstant(due, '12:00'), today: due === day },
                type: 'warning'
            });
        }
    }
};

const startReminderWatcher = () => {
    const begin = () => {
        let busy = false;
        const run = async () => {
            if (busy || mongoose.connection.readyState !== 1) return;
            busy = true;
            try {
                await tick();
            } catch (error) {
                console.error('Reminder check failed:', error.message);
            } finally {
                busy = false;
            }
        };
        run();
        setInterval(run, Number(process.env.REMINDER_TICK_MS) || 5 * 60 * 1000).unref();
    };
    if (mongoose.connection.readyState === 1) begin();
    else mongoose.connection.once('open', begin);
};

module.exports = { timesFor, daysFor, scheduleOf, tick, visitTick, startReminderWatcher, today };
