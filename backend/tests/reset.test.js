// The data reset script: counts first, backs up, needs the database name typed, keeps admins and settings.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const mongoose = require('mongoose');
const { createSuite } = require('./helpers');

const suite = createSuite({ name: 'reset', port: 5036 });
const { check, env, password } = suite;
const backend = path.join(__dirname, '..');
const dbName = 'pms_test_reset';

const script = (extra = []) => {
    try {
        return { code: 0, out: execFileSync('node', ['scripts/resetData.js', ...extra], { cwd: backend, env: { ...env, ADMIN_PASSWORD: password }, stdio: 'pipe' }).toString() };
    } catch (error) {
        return { code: error.status, out: String(error.stdout || '') + String(error.stderr || '') };
    }
};

suite.run(async ({ adminToken }) => {
    const User = require('../models/User');
    const Appointment = require('../models/Appointment');
    const Clinic = require('../models/Clinic');
    const Department = require('../models/Department');
    const Report = require('../models/Report');
    const HealthPost = require('../models/HealthPost');
    const Notification = require('../models/Notification');

    // some data to clear
    const call = suite.call;
    await call('POST', '/admin/doctors', adminToken, { name: 'Asha Verma', email: 'doc1@fixture.com', password, specialization: 'General', experience: 5, consultationFee: 100, qualifications: 'MBBS' });
    await call('POST', '/auth/register', null, { name: 'Patient Alpha', email: 'pat1@fixture.com', password, phone: '9876543210', age: 30, gender: 'Male' });
    await Appointment.collection.insertOne({ reason: 'Checkup', status: 'scheduled' });
    await Report.collection.insertOne({ title: 'Blood test' });
    await HealthPost.collection.insertOne({ title: 'Camp' });
    await Clinic.collection.insertOne({ name: 'Main clinic' });
    await Department.collection.insertOne({ name: 'Cardiology' });
    const count = async (M, filter = {}) => M.countDocuments(filter);

    const backupsBefore = fs.existsSync(path.join(backend, 'backups')) ? fs.readdirSync(path.join(backend, 'backups')).length : 0;

    // dry run changes nothing
    const dry = script();
    check('a plain run only counts', dry.code === 0 && /Nothing was changed/.test(dry.out), dry.out);
    check('it shows the database name', dry.out.includes(dbName));
    check('nothing is deleted by the dry run', (await count(User)) === 3 && (await count(Appointment)) === 1);

    // no confirmation: stops
    const noConfirm = script(['--delete', '--no-backup']);
    check('delete without the database name does nothing', noConfirm.code === 1 && (await count(Appointment)) === 1, noConfirm.out);
    const wrong = script(['--delete', '--no-backup', '--confirm', 'something_else']);
    check('a wrong name does nothing', wrong.code === 1 && (await count(User)) === 3, wrong.out);

    // real delete with backup
    const done = script(['--delete', '--confirm', dbName]);
    check('delete with the right name works', done.code === 0 && /Done\. 1 admin/.test(done.out), done.out);
    check('patients and doctors are gone', (await count(User, { role: { $ne: 'admin' } })) === 0);
    check('the admin account stays', (await count(User, { role: 'admin' })) === 1);
    check('appointments, reports and camps are gone', (await count(Appointment)) === 0 && (await count(Report)) === 0 && (await count(HealthPost)) === 0);
    check('the clinic and departments stay', (await count(Clinic)) === 1 && (await count(Department)) === 1);
    check('notifications are cleared', (await count(Notification)) === 0);

    const dir = path.join(backend, 'backups');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.includes(dbName)) : [];
    check('a backup file was written', files.length >= 1 && fs.readdirSync(dir).length > backupsBefore, files);
    if (files.length) {
        const latest = files.sort().pop();
        const text = fs.readFileSync(path.join(dir, latest), 'utf8');
        check('the backup holds the deleted records', /doc1@fixture.com/.test(text) && /Checkup/.test(text) && /Blood test/.test(text));
        check('the backup does not hold the admin account', !/admin@fixture.com/.test(text));
        files.concat(latest).forEach((f) => fs.rmSync(path.join(dir, f), { force: true }));
    }

    // can the admin still sign in
    const login = await call('POST', '/auth/login', null, { email: 'admin@fixture.com', password });
    check('the admin can still sign in', login.role === 'admin' && Boolean(login.token), login);

    // keeping health camps
    await HealthPost.collection.insertOne({ title: 'Camp 2' });
    await Appointment.collection.insertOne({ reason: 'Again' });
    const keep = script(['--delete', '--keep-health-camps', '--no-backup', '--confirm', dbName]);
    check('health camps can be kept', keep.code === 0 && (await count(HealthPost)) === 1 && (await count(Appointment)) === 0, keep.out);

    // no admin: refuses
    await User.deleteMany({});
    const none = script(['--delete', '--no-backup', '--confirm', dbName]);
    check('it refuses when there is no admin account', none.code === 1 && /no admin account/.test(none.out), none.out);
    await mongoose.connection.db.collection('users').countDocuments();
});
