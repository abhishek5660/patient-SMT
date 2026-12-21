// Time slots: a doctor's weekly hours cut into equal visits, minus what is taken.
const Appointment = require('../models/Appointment');
const { dayOf, today } = require('./clinicTime');

const zone = () => process.env.CLINIC_TIMEZONE || 'Asia/Kolkata';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Used until a doctor sets their own hours, so booking keeps working for everyone
const DEFAULT_WINDOW = { startTime: '09:00', endTime: '17:00' };
// These statuses keep their slot; a cancelled or missed visit gives it back
const HOLDING = ['pending', 'scheduled', 'completed'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const timeOf = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

// How far the clinic's clock is from UTC at an instant (ms)
const offsetAt = (instant) => {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: zone(), hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(new Date(instant));
    const get = (type) => Number(parts.find((p) => p.type === type).value);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    return asUtc - Math.floor(instant / 1000) * 1000;
};

// The moment "2026-12-08 10:15" happens on the clinic's clock
const clinicInstant = (day, time) => {
    const [y, m, d] = day.split('-').map(Number);
    const guess = Date.UTC(y, m - 1, d, Number(time.slice(0, 2)), Number(time.slice(3)));
    const first = guess - offsetAt(guess);
    return new Date(guess - offsetAt(first));
};

const isDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const addDays = (day, count) => new Date(Date.parse(`${day}T00:00:00Z`) + count * 86400000).toISOString().slice(0, 10);
const weekdayOf = (day) => DAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];

const slotLength = (doctor) => {
    const own = Number(doctor.slotMinutes);
    if (Number.isInteger(own) && own >= 5 && own <= 120) return own;
    return Number(process.env.CONSULT_MINUTES) || 15;
};

// The hours a doctor sees patients, as { day, startTime, endTime } rows
const weeklyHours = (doctor) => {
    const own = (doctor.availableSlots || [])
        .map((row) => ({ day: String(row.day || '').slice(0, 3), startTime: row.startTime, endTime: row.endTime }))
        .filter((row) => DAYS.includes(row.day) && TIME.test(row.startTime || '') && TIME.test(row.endTime || '')
            && minutesOf(row.endTime) > minutesOf(row.startTime));
    if (own.length) return { rows: own, isDefault: false };
    return { rows: DAYS.map((day) => ({ day, ...DEFAULT_WINDOW })), isDefault: true };
};

// The leave entry covering a clinic day, or null. The doctor must have been loaded with +daysOff.
const leaveOn = (doctor, day) => (doctor.daysOff || []).find((entry) => entry.from <= day && day <= entry.to) || null;

// Slots for one clinic day, each marked free or not
const slotsForDay = async (doctor, day, { excludeId, now = Date.now() } = {}) => {
    const leave = leaveOn(doctor, day);
    if (leave) {
        // Only the dates are passed on; the doctor's note stays private
        return { slots: [], minutes: slotLength(doctor), isDefault: false, closed: true, onLeave: { from: leave.from, to: leave.to }, weekdays: [...new Set(weeklyHours(doctor).rows.map((r) => r.day))] };
    }
    const { rows, isDefault } = weeklyHours(doctor);
    const minutes = slotLength(doctor);
    const windows = rows.filter((row) => row.day === weekdayOf(day));

    const taken = await Appointment.find({
        doctor: doctor._id,
        status: { $in: HOLDING },
        appointmentDate: { $gte: clinicInstant(day, '00:00'), $lt: clinicInstant(addDays(day, 1), '00:00') },
        ...(excludeId ? { _id: { $ne: excludeId } } : {})
    }).select('appointmentDate').lean();
    const busy = taken.map((a) => a.appointmentDate.getTime());

    const seen = new Set();
    const slots = [];
    for (const window of windows) {
        for (let at = minutesOf(window.startTime); at + minutes <= minutesOf(window.endTime); at += minutes) {
            const time = timeOf(at);
            if (seen.has(time)) continue;
            seen.add(time);
            const start = clinicInstant(day, time);
            const end = start.getTime() + minutes * 60000;
            const past = start.getTime() <= now;
            slots.push({
                time,
                start,
                past,
                available: !past && !busy.some((b) => b >= start.getTime() && b < end)
            });
        }
    }
    slots.sort((a, b) => a.start - b.start);
    return { slots, minutes, isDefault, closed: windows.length === 0, weekdays: [...new Set(rows.map((r) => r.day))] };
};

// Why a requested time cannot be booked, or null when it can
const slotProblem = async (doctor, when, excludeId) => {
    const { slots, onLeave } = await slotsForDay(doctor, dayOf(when), { excludeId });
    if (onLeave) return `Dr. ${doctor.name} is on leave on that day. Please choose another date.`;
    const slot = slots.find((s) => s.start.getTime() === when.getTime());
    if (!slot) return 'Please choose one of the available time slots';
    if (slot.past) return 'That time has already passed. Please choose a later slot.';
    if (!slot.available) return 'That time slot has just been taken. Please choose another.';
    return null;
};

// Checks the hours a doctor typed in; returns the clean rows or an error message
const cleanHours = (input) => {
    if (!Array.isArray(input)) return { error: 'Consulting hours are not valid' };
    if (input.length > 21) return { error: 'Too many time ranges' };
    const rows = [];
    for (const row of input) {
        const day = String(row?.day || '').slice(0, 3);
        if (!DAYS.includes(day)) return { error: 'Choose a valid day for each time range' };
        if (!TIME.test(row.startTime || '') || !TIME.test(row.endTime || '')) return { error: 'Enter start and end times for each range' };
        if (minutesOf(row.endTime) <= minutesOf(row.startTime)) return { error: `On ${day}, the end time must be after the start time` };
        rows.push({ day, startTime: row.startTime, endTime: row.endTime });
    }
    return { rows };
};

module.exports = {
    DAYS, HOLDING, today, isDay, addDays, slotLength, weeklyHours, slotsForDay, slotProblem, cleanHours, clinicInstant, leaveOn
};
