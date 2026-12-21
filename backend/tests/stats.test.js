// The admin overview and the doctor earnings page must show real numbers from the database.
const mongoose = require('mongoose');
const { createSuite } = require('./helpers');

const suite = createSuite({ name: 'stats', port: 5032 });
const { call, check, password } = suite;

const DAY = 24 * 60 * 60 * 1000;
const ZONE = 'Asia/Kolkata';
const partsOf = (date) => {
    const [year, month] = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: ZONE }).format(date).split('-').map(Number);
    return { year, month };
};
const sameList = (a, b) => Array.isArray(a) && a.length === b.length && a.every((v, i) => v === b[i]);

suite.run(async ({ adminToken }) => {
    const Payment = require('../models/Payment');
    const Appointment = require('../models/Appointment');
    const User = require('../models/User');

    // ---- an empty clinic shows zeros and no invented percentages
    const empty = await call('GET', '/admin/stats', adminToken);
    check('stats load', empty.success === true, empty);
    check('empty: 12 zero months this year', sameList(empty.data?.revenueByMonth?.thisYear, Array(12).fill(0)));
    check('empty: 12 zero months last year', sameList(empty.data?.revenueByMonth?.lastYear, Array(12).fill(0)));
    check('empty: no percentage to show', ['patients', 'doctors', 'appointments', 'revenue'].every((k) => empty.data?.trends?.[k]?.change === null));
    check('stats only for admin', (await call('GET', '/admin/stats', null)).status === 401);

    // ---- people
    const mkPatient = async (n) => (await call('POST', '/auth/register', null, { name: `Patient ${n}`, email: `p${n}@fixture.com`, password, phone: '9876543210', age: 30, gender: 'Male' }));
    const p1 = await mkPatient(1);
    const p2 = await mkPatient(2);
    const doc = await call('POST', '/admin/doctors', adminToken, { name: 'Doc One', email: 'doc1@fixture.com', password, specialization: 'General', experience: 5, consultationFee: 100, qualifications: 'MBBS' });
    const doc2 = await call('POST', '/admin/doctors', adminToken, { name: 'Doc Two', email: 'doc2@fixture.com', password, specialization: 'General', experience: 5, consultationFee: 100, qualifications: 'MBBS' });
    const docToken = (await call('POST', '/auth/login', null, { email: 'doc1@fixture.com', password })).token;
    const doc2Token = (await call('POST', '/auth/login', null, { email: 'doc2@fixture.com', password })).token;
    const a1 = await Appointment.create({ patient: p1._id, doctor: doc.data._id, appointmentDate: new Date(), reason: 'Checkup' });
    const a2 = await Appointment.create({ patient: p2._id, doctor: doc2.data._id, appointmentDate: new Date(), reason: 'Checkup' });

    // ---- payments: now, 40 days ago, a year ago, plus ones that must not count
    const now = new Date();
    const fortyAgo = new Date(now.getTime() - 40 * DAY);
    const yearAgo = new Date(now.getTime() - 365 * DAY);
    const pay = (patient, appointment, amount, when, status = 'completed', method = 'UPI') => Payment.create({ patient, appointment, amount, status, method, paidAt: when, createdAt: when });
    await pay(p1._id, a1._id, 100, now);
    await pay(p1._id, a1._id, 50, fortyAgo);
    await pay(p1._id, a1._id, 200, yearAgo);
    await pay(p1._id, a1._id, 999, now, 'pending');
    await pay(p1._id, a1._id, 888, now, 'failed');
    await pay(p2._id, a2._id, 70, now);

    const expected = { thisYear: Array(12).fill(0), lastYear: Array(12).fill(0) };
    const thisY = partsOf(now).year;
    [[170, now], [50, fortyAgo], [200, yearAgo]].forEach(([amount, when]) => {
        const { year, month } = partsOf(when);
        if (year === thisY) expected.thisYear[month - 1] += amount;
        else if (year === thisY - 1) expected.lastYear[month - 1] += amount;
    });

    const stats = await call('GET', '/admin/stats', adminToken);
    const d = stats.data || {};
    check('year reported', d.revenueByMonth?.year === thisY, d.revenueByMonth?.year);
    check('this year by month matches the payments', sameList(d.revenueByMonth?.thisYear, expected.thisYear), [d.revenueByMonth?.thisYear, expected.thisYear]);
    check('last year by month matches the payments', sameList(d.revenueByMonth?.lastYear, expected.lastYear), [d.revenueByMonth?.lastYear, expected.lastYear]);
    check('pending and failed payments never counted', JSON.stringify(d.revenueByMonth).indexOf('999') === -1 && JSON.stringify(d.revenueByMonth).indexOf('888') === -1);
    check('total revenue = completed payments', d.totalRevenue === 100 + 50 + 200 + 70, d.totalRevenue);
    check('revenue last 30 days', d.trends?.revenue?.last30 === 170, d.trends?.revenue);
    check('revenue change vs the 30 days before (+240%)', d.trends?.revenue?.change === 240, d.trends?.revenue);
    check('new patients in 30 days', d.trends?.patients?.last30 === 2 && d.trends?.patients?.change === null, d.trends?.patients);
    check('new doctors in 30 days', d.trends?.doctors?.last30 === 2, d.trends?.doctors);

    // older patients create a real change figure (1 patient in the window before, 2 now = +100%)
    await User.collection.insertOne({ name: 'Old Patient', email: 'old@fixture.com', role: 'patient', password: 'x', createdAt: new Date(now.getTime() - 45 * DAY) });
    const grown = (await call('GET', '/admin/stats', adminToken)).data;
    check('patient change vs the 30 days before', grown.trends?.patients?.change === 100, grown.trends?.patients);

    // ---- doctor earnings are real and private to that doctor
    const mine = (await call('GET', '/doctor/stats', docToken)).data || {};
    check('doctor total earnings (own payments only)', mine.totalEarnings === 350, mine.totalEarnings);
    const sameMonth = partsOf(now).month === partsOf(fortyAgo).month && partsOf(now).year === partsOf(fortyAgo).year;
    check('doctor this-month earnings', mine.monthEarnings === (sameMonth ? 150 : 100), mine.monthEarnings);
    check('doctor change on last month is a number or null', mine.monthChange === null || typeof mine.monthChange === 'number', mine.monthChange);
    check('doctor sees 3 recent payments, newest first', mine.recentPayments?.length === 3 && mine.recentPayments[0].amount === 100 && mine.recentPayments[2].amount === 200, mine.recentPayments?.map((p) => p.amount));
    check('payment rows show the patient name', mine.recentPayments?.[0]?.patient === 'Patient 1', mine.recentPayments?.[0]);
    check('payment rows carry no extra private data', Object.keys(mine.recentPayments?.[0] || {}).sort().join(',') === '_id,amount,method,paidAt,patient', Object.keys(mine.recentPayments?.[0] || {}));
    const other = (await call('GET', '/doctor/stats', doc2Token)).data || {};
    check("the other doctor sees only their own money", other.totalEarnings === 70 && other.recentPayments?.length === 1 && other.recentPayments[0].patient === 'Patient 2', other);
    check('patients cannot read doctor stats', (await call('GET', '/doctor/stats', p1.token)).status === 403);

    // ---- a doctor with no payments
    const none = await call('POST', '/admin/doctors', adminToken, { name: 'Doc Three', email: 'doc3@fixture.com', password, specialization: 'General', experience: 5, consultationFee: 100, qualifications: 'MBBS' });
    const noneToken = (await call('POST', '/auth/login', null, { email: 'doc3@fixture.com', password })).token;
    const zero = (await call('GET', '/doctor/stats', noneToken)).data || {};
    check('doctor with no payments: zeros, empty list, no invented change', zero.totalEarnings === 0 && zero.monthEarnings === 0 && zero.monthChange === null && zero.recentPayments?.length === 0, zero);
    check('doctor was created', none.success === true);
    await mongoose.connection.db.collection('payments').deleteMany({});
});
