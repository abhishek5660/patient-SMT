// Doctor leave: booking and walk-ins refuse days off, booked patients are told, notes stay private.
const { createSuite, sleep } = require('./helpers');
const { today, readableDate } = require('../utils/clinicTime');
const { addDays, clinicInstant } = require('../utils/slots');

const suite = createSuite({ name: 'leave', port: 5033 });
const { call, check, password } = suite;

suite.run(async ({ adminToken }) => {
    const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const mkDoctor = async (n, name) => {
        const made = await call('POST', '/admin/doctors', adminToken, { name, email: `doc${n}@fixture.com`, password, specialization: 'General', experience: 5, consultationFee: 100, qualifications: 'MBBS' });
        const token = (await call('POST', '/auth/login', null, { email: `doc${n}@fixture.com`, password })).token;
        await call('PUT', '/users/profile', token, { slotMinutes: 5, availableSlots: DAYS.map((day) => ({ day, startTime: '00:00', endTime: '23:55' })) });
        return { id: made.data._id, token, name };
    };
    const mkPatient = async (n, name) => {
        const r = await call('POST', '/auth/register', null, { name, email: `pat${n}@fixture.com`, password, phone: '9876543210', age: 30, gender: 'Male' });
        return { id: r._id, token: r.token };
    };
    const d1 = await mkDoctor(1, 'Asha Verma');
    const d2 = await mkDoctor(2, 'Ravi Mehta');
    const pA = await mkPatient('a', 'Patient Alpha');
    const pB = await mkPatient('b', 'Patient Bravo');

    const t0 = today();
    const day = (n) => addDays(t0, n);
    const slotAt = async (doctor, date, token = pA.token) => (await call('GET', `/appointments/slots?doctorId=${doctor.id}&date=${date}`, token)).data;
    const firstFree = async (doctor, date) => (await slotAt(doctor, date)).slots.find((s) => s.available);
    const book = async (patient, doctor, date) => {
        const slot = await firstFree(doctor, date);
        return call('POST', '/appointments', patient.token, { doctorId: doctor.id, appointmentDate: slot.startsAt, reason: 'Checkup' });
    };
    const notes = async (token) => (await call('GET', '/notifications', token)) ;
    const titles = async (token) => { const r = await fetch(`${suite.base}/api/notifications`, { headers: { Authorization: `Bearer ${token}` } }); return (await r.json()).map((n) => n.title); };

    // ---- before any leave: booking works
    check('slots exist on a normal day', (await slotAt(d1, day(3))).slots.length > 0);
    const early = await book(pA, d1, day(4));
    check('patient booked a visit for day+4', early.success === true, early);
    const mid = await book(pB, d1, day(5));
    check('second patient booked a visit for day+5', mid.success === true, mid);

    // ---- who may manage leave
    check('visitor cannot list leave', (await call('GET', '/doctor/leave', null)).status === 401);
    check('patient cannot add leave', (await call('POST', '/doctor/leave', pA.token, { from: day(4), to: day(4) })).status === 403);
    check('admin route is closed to doctors', (await call('POST', `/admin/doctors/${d1.id}/leave`, d1.token, { from: day(4), to: day(4) })).status === 403);

    // ---- validation
    const add = (token, body) => call('POST', '/doctor/leave', token, body);
    check('missing dates refused', (await add(d1.token, {})).status === 400);
    check('bad date refused', (await add(d1.token, { from: '2026-13-45', to: '2026-13-46' })).status === 400);
    check('start in the past refused', (await add(d1.token, { from: addDays(t0, -1), to: day(1) })).status === 400);
    check('end before start refused', (await add(d1.token, { from: day(6), to: day(5) })).status === 400);
    check('more than 90 days refused', (await add(d1.token, { from: day(10), to: day(120) })).status === 400);
    check('over a year ahead refused', (await add(d1.token, { from: day(400), to: day(401) })).status === 400);
    check('nothing was saved by the refusals', (await call('GET', '/doctor/leave', d1.token)).data.length === 0);

    // ---- adding leave over day+4 .. day+5: patients are told, visits are listed, not cancelled
    const made = await add(d1.token, { from: day(4), to: day(5), note: 'Surgery at city hospital' });
    check('leave added', made.status === 201 && made.data.length === 1 && made.data[0].from === day(4), made);
    check('both booked visits are listed for the doctor', made.affected?.length === 2 && made.affected.some((a) => a.patient === 'Patient Alpha') && made.affected.some((a) => a.patient === 'Patient Bravo'), made.affected);
    await sleep(600);
    const alphaTitles = await titles(pA.token);
    check('patient was told about the leave', alphaTitles.includes('Doctor on leave on your visit day'), alphaTitles);
    const alphaNote = await (await fetch(`${suite.base}/api/notifications`, { headers: { Authorization: `Bearer ${pA.token}` } })).json();
    const leaveNote = alphaNote.find((n) => n.title === 'Doctor on leave on your visit day');
    check('the notice names the doctor and the days, not the private reason', leaveNote && /Asha Verma/.test(leaveNote.message) && !/Surgery/.test(leaveNote.message), leaveNote?.message);
    const stillThere = await call('GET', '/appointments', pA.token);
    check('the booked visit was not cancelled', stillThere.data.some((a) => a.status === 'pending' || a.status === 'scheduled'));
    check('the same leave cannot be added twice', (await add(d1.token, { from: day(4), to: day(5) })).status === 409);

    // ---- slots and booking on those days
    const closed = await slotAt(d1, day(4));
    check('slots for a leave day: none, marked on leave', closed.slots.length === 0 && closed.closed === true && closed.onLeave?.from === day(4) && closed.onLeave?.to === day(5), closed);
    check('patients never see the private note', !JSON.stringify(closed).includes('Surgery'));
    check('the last leave day is also closed', (await slotAt(d1, day(5))).slots.length === 0);
    check('the day before is open', (await slotAt(d1, day(3))).slots.length > 0);
    check('the day after is open', (await slotAt(d1, day(6))).slots.length > 0);
    check('another doctor is not affected', (await slotAt(d2, day(4))).slots.length > 0);
    const when = clinicInstant(day(4), '10:00').toISOString();
    const refused = await call('POST', '/appointments', pB.token, { doctorId: d1.id, appointmentDate: when, reason: 'Checkup' });
    check('booking a leave day is refused with a clear message', refused.status === 409 && /on leave/i.test(refused.message || ''), refused);
    const open = await firstFree(d1, day(6));
    const move = await call('PUT', `/appointments/${early.data._id}`, pA.token, { appointmentDate: clinicInstant(day(5), '11:00').toISOString() });
    check('moving a visit onto a leave day is refused', move.status === 409 && /on leave/i.test(move.message || ''), move);
    const moveOk = await call('PUT', `/appointments/${early.data._id}`, pA.token, { appointmentDate: open.startsAt });
    check('moving it to an open day works', moveOk.success === true, moveOk);

    // ---- the note is private everywhere else too
    const list = await call('GET', '/users/doctors', pA.token);
    check('doctor list has no leave data', !JSON.stringify(list).includes('Surgery') && !JSON.stringify(list).includes('daysOff'));
    const profile = await call('GET', `/users/${d1.id}`, pA.token);
    check('doctor profile has no leave data', !JSON.stringify(profile).includes('Surgery') && !JSON.stringify(profile).includes('daysOff'));
    const pub = await (await fetch(`${suite.base}/api/public/doctors`)).text();
    check('public doctor list has no leave data', !pub.includes('Surgery') && !pub.includes('daysOff'));

    // ---- the doctor sees their own list, others do not
    const mine = await call('GET', '/doctor/leave', d1.token);
    check('doctor sees their leave with the note', mine.data.length === 1 && mine.data[0].note === 'Surgery at city hospital', mine);
    check('another doctor sees none', (await call('GET', '/doctor/leave', d2.token)).data.length === 0);
    const entryId = mine.data[0]._id;
    check('another doctor cannot remove it', (await call('DELETE', `/doctor/leave/${entryId}`, d2.token)).status === 404);
    check('it is still there', (await call('GET', '/doctor/leave', d1.token)).data.length === 1);

    // ---- a doctor cannot book a visit on their own leave day either
    const onLeaveBook = await call('POST', '/doctor/appointments', d1.token, { patientId: pA.id, appointmentDate: clinicInstant(day(4), '10:00').toISOString(), reason: 'Follow-up' });
    check('a doctor booking onto their own leave day is refused', onLeaveBook.status === 400 && /on leave/i.test(onLeaveBook.message || ''), onLeaveBook);

    // ---- walk-ins on a leave day
    const todayLeave = await add(d2.token, { from: t0, to: t0, note: 'Unwell' });
    check('leave starting today is allowed', todayLeave.status === 201, todayLeave);
    const walk = await call('POST', '/admin/walk-in', adminToken, { name: 'Walk In', doctorId: d2.id });
    check('a walk-in token for a doctor on leave today is refused', walk.status === 409 && /on leave today/i.test(walk.message || ''), walk);
    const walkOther = await call('POST', '/admin/walk-in', adminToken, { name: 'Walk In', doctorId: d1.id });
    check('a walk-in for a doctor who is working still works', walkOther.status === 201, walkOther);

    // ---- removing leave opens the days again
    const removed = await call('DELETE', `/doctor/leave/${entryId}`, d1.token);
    check('leave removed', removed.success === true && removed.data.length === 0, removed);
    check('day is open again', (await slotAt(d1, day(4))).slots.length > 0);
    check('removing twice is a 404', (await call('DELETE', `/doctor/leave/${entryId}`, d1.token)).status === 404);
    check('bad id is a 404', (await call('DELETE', '/doctor/leave/not-an-id', d1.token)).status === 404);

    // ---- admin manages any doctor's leave
    const adminAdd = await call('POST', `/admin/doctors/${d1.id}/leave`, adminToken, { from: day(8), to: day(9), note: 'Conference' });
    check('admin can add leave for a doctor', adminAdd.status === 201 && adminAdd.data.length === 1, adminAdd);
    check('the doctor sees it', (await call('GET', '/doctor/leave', d1.token)).data.some((e) => e.from === day(8)));
    check('admin can list it', (await call('GET', `/admin/doctors/${d1.id}/leave`, adminToken)).data.length === 1);
    check('admin leave closes the slots', (await slotAt(d1, day(8))).slots.length === 0);
    check('unknown doctor is a 404', (await call('POST', '/admin/doctors/64b000000000000000000000/leave', adminToken, { from: day(8), to: day(8) })).status === 404);
    check('a patient id is not a doctor', (await call('POST', `/admin/doctors/${pA.id}/leave`, adminToken, { from: day(8), to: day(8) })).status === 404);
    const adminRemove = await call('DELETE', `/admin/doctors/${d1.id}/leave/${adminAdd.data[0]._id}`, adminToken);
    check('admin can remove it', adminRemove.success === true && adminRemove.data.length === 0, adminRemove);

    // ---- leave that has finished is dropped
    const User = require('../models/User');
    await User.collection.updateOne({ email: 'doc2@fixture.com' }, { $push: { daysOff: { from: addDays(t0, -20), to: addDays(t0, -10), note: 'Old' } } });
    check('finished leave is not listed', (await call('GET', '/doctor/leave', d2.token)).data.every((e) => e.to >= t0));
    check('readable range helper works', typeof readableDate(clinicInstant(t0, '12:00')) === 'string');
});
