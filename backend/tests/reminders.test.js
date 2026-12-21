// Reminders before a booked visit: the evening before and about two hours before.
// The clock is passed in, so each case is checked at an exact moment.
const mongoose = require('mongoose');
const { createSuite, sleep } = require('./helpers');
const { today } = require('../utils/clinicTime');
const { addDays, clinicInstant } = require('../utils/slots');

const suite = createSuite({ name: 'reminders', port: 5034, extraEnv: { REMINDER_TICK_MS: '86400000' } });
const { call, check, password } = suite;

suite.run(async ({ adminToken }) => {
    const Appointment = require('../models/Appointment');
    const reminders = require('../utils/reminders');

    const doctor = (await call('POST', '/admin/doctors', adminToken, { name: 'Asha Verma', email: 'doc1@fixture.com', password, specialization: 'General', experience: 5, consultationFee: 100, qualifications: 'MBBS' })).data;
    const mkPatient = async (n, name, language) => {
        const r = await call('POST', '/auth/register', null, { name, email: `pat${n}@fixture.com`, password, phone: '9876543210', age: 30, gender: 'Male' });
        if (language) await call('PUT', '/users/profile', r.token, { language });
        return { id: r._id, token: r.token };
    };
    const A = await mkPatient('a', 'Patient Alpha');
    const B = await mkPatient('b', 'Patient Bravo');
    const C = await mkPatient('c', 'Patient Charlie');
    const H = await mkPatient('h', 'Patient Hindi', 'hi');
    const V = await mkPatient('v', 'Patient Video');
    const F = await mkPatient('f', 'Patient Far');

    const D = today();
    const tomorrow = addDays(D, 1);
    const at = (day, time) => clinicInstant(day, time);
    const HOUR = 3600000;
    let tokenNo = 0;
    const visit = (patient, date, extra = {}) => Appointment.create({
        patient: patient.id, doctor: doctor._id, appointmentDate: date, reason: 'Checkup', status: 'scheduled',
        token: { number: ++tokenNo, day: date.toISOString().slice(0, 10), position: tokenNo, state: 'waiting' }, ...extra
    });
    const titles = async (patient) => {
        const res = await fetch(`${suite.base}/api/notifications`, { headers: { Authorization: `Bearer ${patient.token}` } });
        return (await res.json()).map((n) => n.title);
    };
    const messages = async (patient, title) => {
        const res = await fetch(`${suite.base}/api/notifications`, { headers: { Authorization: `Bearer ${patient.token}` } });
        return (await res.json()).filter((n) => n.title === title).map((n) => n.message);
    };
    const count = async (patient, title) => (await titles(patient)).filter((t) => t === title).length;
    const ago = (ms, base) => new Date(base.getTime() - ms);

    // ================= evening before =================
    const evening = at(D, '18:10');
    const visitA = await visit(A, at(tomorrow, '10:00'), { createdAt: ago(24 * HOUR, evening) });
    check('before 18:00 nothing is sent', (await reminders.visitTick(at(D, '17:00'))) === undefined && (await count(A, 'Visit tomorrow')) === 0);

    await reminders.visitTick(evening);
    await sleep(300);
    check('at 18:10 the evening reminder is sent', (await count(A, 'Visit tomorrow')) === 1, await titles(A));
    const text = (await messages(A, 'Visit tomorrow'))[0] || '';
    check('it names the doctor, the time and the token', /Asha Verma/.test(text) && /10:00/.test(text) && /Token 001/.test(text), text);
    check('it says to cancel if they cannot come', /cancel or move/i.test(text), text);
    await reminders.visitTick(evening);
    await reminders.visitTick(new Date(evening.getTime() + 20 * 60000));
    await sleep(300);
    check('later checks do not send it again', (await count(A, 'Visit tomorrow')) === 1);

    // moved visit: reminded again for the new time
    await Appointment.updateOne({ _id: visitA._id }, { $set: { appointmentDate: at(tomorrow, '11:00') } });
    await reminders.visitTick(new Date(evening.getTime() + 30 * 60000));
    await sleep(300);
    check('a visit moved to a new time is reminded again', (await count(A, 'Visit tomorrow')) === 2, await titles(A));
    check('and the new time is in the text', (await messages(A, 'Visit tomorrow')).some((m) => /11:00/.test(m)));

    // booked after 18:00: the booking confirmation is enough
    await visit(B, at(tomorrow, '09:00'), { createdAt: ago(10 * 60000, evening) });
    await reminders.visitTick(evening);
    await sleep(300);
    check('a visit booked after 18:00 gets no evening reminder', (await count(B, 'Visit tomorrow')) === 0);

    // not open visits
    const cancelled = await visit(B, at(tomorrow, '12:00'), { createdAt: ago(24 * HOUR, evening), status: 'cancelled' });
    const done = await visit(B, at(tomorrow, '12:30'), { createdAt: ago(24 * HOUR, evening), status: 'completed' });
    await reminders.visitTick(evening);
    await sleep(300);
    check('cancelled and completed visits get nothing', (await count(B, 'Visit tomorrow')) === 0 && cancelled && done);

    // too late: the window is two hours
    const lateOne = await visit(C, at(tomorrow, '10:00'), { createdAt: ago(24 * HOUR, evening) });
    await reminders.visitTick(at(D, '20:30'));
    await sleep(300);
    check('after the two-hour window it is not sent', (await count(C, 'Visit tomorrow')) === 0 && lateOne);

    // days further away are not reminded yet
    const far = await visit(F, at(addDays(D, 2), '10:00'), { createdAt: ago(48 * HOUR, evening) });
    await reminders.visitTick(evening);
    await sleep(300);
    check('a visit two days away gets no reminder yet', (await count(F, 'Visit tomorrow')) === 0 && far);

    // Hindi
    await visit(H, at(tomorrow, '10:30'), { createdAt: ago(24 * HOUR, evening) });
    await reminders.visitTick(evening);
    await sleep(300);
    check('a Hindi patient gets it in Hindi', (await titles(H)).includes('कल आपकी विज़िट है'), await titles(H));

    // ================= about two hours before =================
    const now2 = at(D, '14:00');
    const today3 = await visit(C, at(D, '15:50'), { createdAt: ago(5 * HOUR, now2) });
    await reminders.visitTick(now2);
    await sleep(300);
    check('1h50 before: the two-hour reminder is sent', (await count(C, 'Your visit is in about 2 hours')) === 1, await titles(C));
    const soonText = (await messages(C, 'Your visit is in about 2 hours'))[0] || '';
    check('it carries the time and token', /03:50|3:50/.test(soonText) && /Token/.test(soonText), soonText);
    await reminders.visitTick(at(D, '14:05'));
    await sleep(300);
    check('only once', (await count(C, 'Your visit is in about 2 hours')) === 1 && today3);

    const tooEarly = await visit(B, at(D, '19:00'), { createdAt: ago(5 * HOUR, now2) });
    await reminders.visitTick(now2);
    await sleep(300);
    check('five hours before: nothing yet', (await count(B, 'Your visit is in about 2 hours')) === 0 && tooEarly);

    const justBooked = await visit(B, at(D, '15:30'), { createdAt: ago(10 * 60000, now2) });
    await reminders.visitTick(now2);
    await sleep(300);
    check('booked within the last two hours: no reminder', (await count(B, 'Your visit is in about 2 hours')) === 0 && justBooked);

    await visit(V, at(D, '15:40'), { createdAt: ago(5 * HOUR, now2), mode: 'video' });
    await reminders.visitTick(now2);
    await sleep(300);
    const videoText = (await messages(V, 'Your visit is in about 2 hours'))[0] || '';
    check('a video visit is told to join from My Appointments', /video visit/i.test(videoText) && /Join/i.test(videoText), videoText);

    // a visit already in the past is never reminded
    const past = await visit(H, at(D, '09:00'), { createdAt: ago(24 * HOUR, now2) });
    await reminders.visitTick(now2);
    await sleep(300);
    check('a visit in the past gets nothing', (await count(H, 'Your visit is in about 2 hours')) === 0 && past);

    // the regular tick runs it too (this is what the server timer calls)
    const viaTick = await visit(A, at(D, '16:00'), { createdAt: ago(5 * HOUR, now2) });
    await reminders.tick(now2);
    await sleep(300);
    check('the regular reminder tick sends visit reminders', (await count(A, 'Your visit is in about 2 hours')) === 1 && viaTick);

    // flags are recorded against the visit time
    const stored = await Appointment.findById(visitA._id).lean();
    check('the sent reminder is recorded against the visit time', String(stored.visitReminders?.evening) === String(at(tomorrow, '11:00')), stored.visitReminders);
    await mongoose.connection.db.collection('notifications').deleteMany({});
});
