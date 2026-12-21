// Checks for the health readings (blood pressure, heart rate, sugar).
// Runs the real server against a throwaway database.
const { spawn, execFileSync } = require('child_process');
const dir = require('path').join(__dirname, '..');
const mongoose = require(dir + '/node_modules/mongoose');

const PORT = 5018;
const base = `http://localhost:${PORT}/api`;
const MONGO = `${(process.env.MONGO_TEST_URI || 'mongodb://localhost:27017').replace(/\/+$/, '')}/pms_vitals_test`;
const password = `Fixture-${Math.random().toString(36).slice(2, 10)}-9A`;
const env = { ...process.env, MONGO_URI: MONGO, PORT: String(PORT), NODE_ENV: 'development', JWT_SECRET: 'vitals-test-secret', BREVO_API_KEY: '', CLINIC_TIMEZONE: 'Asia/Kolkata' };

let passed = 0;
const failed = [];
const check = (name, ok, extra) => {
    if (ok) passed += 1;
    else failed.push(name + (extra !== undefined ? ` → ${JSON.stringify(extra)}` : ''));
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && extra !== undefined ? ' → ' + JSON.stringify(extra) : ''}`);
};
const call = async (method, url, token, body, extra = {}) => {
    const res = await fetch(base + url, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra },
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ...data };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ago = (days, hours = 0) => new Date(Date.now() - days * 86400000 - hours * 3600000).toISOString();

(async () => {
    await mongoose.connect(MONGO);
    await mongoose.connection.db.dropDatabase();
    const server = spawn('node', ['server.js'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    server.stdout.on('data', (d) => { log += d; });
    server.stderr.on('data', (d) => { log += d; });
    try {
        for (let i = 0; i < 60; i += 1) {
            try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); }
        }
        execFileSync('node', ['scripts/createAdmin.js', '--email', 'admin@fixture.com', '--name', 'Test Admin'], { cwd: dir, env: { ...env, ADMIN_PASSWORD: password }, stdio: 'pipe' });
        const admin = (await call('POST', '/auth/login', null, { email: 'admin@fixture.com', password })).token;
        const reg = async (name, role, extra = {}) => {
            const slug = name.toLowerCase().replace(/\W+/g, '');
            return call('POST', '/auth/register', null, { name, email: `${slug}@fixture.com`, password, role, gender: 'Female', age: 30, ...extra });
        };
        const p1 = await reg('Neha Sharma', 'patient', { phone: '9000000001' });
        const p2 = await reg('Imran Khan', 'patient', { phone: '9000000002' });
        await call('POST', '/admin/doctors', admin, { name: 'Asha Verma', email: 'asha@fixture.com', password, specialization: 'Cardiology', experience: 6, consultationFee: 120, qualifications: 'MBBS' });
        const doc = (await call('POST', '/auth/login', null, { email: 'asha@fixture.com', password })).token;

        console.log('\n-- who can use it');
        check('visitor cannot read', (await call('GET', '/vitals', null)).status === 401);
        check('visitor cannot add', (await call('POST', '/vitals', null, { heartRate: 70 })).status === 401);
        check('doctor cannot read', (await call('GET', '/vitals', doc)).status === 403);
        check('doctor cannot add', (await call('POST', '/vitals', doc, { heartRate: 70 })).status === 403);
        check('admin cannot add', (await call('POST', '/vitals', admin, { heartRate: 70 })).status === 403);
        const first = await call('GET', '/vitals', p1.token);
        check('a new patient has no readings', first.status === 200 && first.data.readings.length === 0 && first.data.summary.count === 0 && first.data.summary.heartRate.latest === null && first.data.summary.heartRate.avg === null, first);

        console.log('\n-- adding readings');
        const bp = await call('POST', '/vitals', p1.token, { systolic: 120, diastolic: 80, heartRate: 72 });
        check('blood pressure and heart rate saved', bp.status === 201 && bp.data.systolic === 120 && bp.data.diastolic === 80 && bp.data.heartRate === 72 && bp.data.glucose === null, bp);
        check('the time defaults to now', Math.abs(new Date(bp.data.takenAt) - Date.now()) < 15000, bp.data?.takenAt);
        const sugar = await call('POST', '/vitals', p1.token, { glucose: 96, glucoseTiming: 'fasting', note: '  before breakfast  ', takenAt: ago(1) });
        check('sugar with when it was checked', sugar.status === 201 && sugar.data.glucose === 96 && sugar.data.glucoseTiming === 'fasting' && sugar.data.note === 'before breakfast', sugar);
        check('numbers sent as text are accepted', (await call('POST', '/vitals', p1.token, { heartRate: '68', takenAt: ago(2) })).status === 201);
        check('empty fields are ignored', (await call('POST', '/vitals', p1.token, { heartRate: 70, systolic: '', diastolic: '', glucose: '', takenAt: ago(3) })).status === 201);

        console.log('\n-- refused readings');
        const refuse = async (name, body, text) => {
            const r = await call('POST', '/vitals', p1.token, body);
            check(name, r.status === 400 && (!text || r.message.includes(text)), r);
        };
        await refuse('nothing at all', {}, 'at least one');
        await refuse('only a note', { note: 'hello' }, 'at least one');
        await refuse('only the upper pressure', { systolic: 120 }, 'both');
        await refuse('only the lower pressure', { diastolic: 80 }, 'both');
        await refuse('upper lower than lower', { systolic: 80, diastolic: 120 }, 'higher');
        await refuse('upper equal to lower', { systolic: 90, diastolic: 90 }, 'higher');
        await refuse('pressure far too high', { systolic: 400, diastolic: 80 });
        await refuse('heart rate too low', { heartRate: 5 }, 'Heart rate');
        await refuse('heart rate too high', { heartRate: 500 });
        await refuse('heart rate with decimals', { heartRate: 70.5 });
        await refuse('sugar too high', { glucose: 9000 }, 'Blood sugar');
        await refuse('sugar as words', { glucose: 'high' });
        await refuse('negative number', { heartRate: -70 });
        await refuse('not a number', { heartRate: 'NaN' });
        await refuse('an object instead of a number', { heartRate: { $gt: 0 } });
        await refuse('an unknown sugar timing', { glucose: 90, glucoseTiming: 'whenever' }, 'when');
        await refuse('a bad date', { heartRate: 70, takenAt: 'yesterday-ish' }, 'date');
        await refuse('a time in the future', { heartRate: 70, takenAt: new Date(Date.now() + 3600000).toISOString() }, 'future');
        await refuse('older than a year', { heartRate: 70, takenAt: ago(400) }, 'year');
        const long = await call('POST', '/vitals', p1.token, { heartRate: 70, note: 'x'.repeat(500) });
        check('a very long note is cut short, not refused', long.status === 201 && long.data.note.length === 200, long.data?.note?.length);
        const unsafe = await call('POST', '/vitals', p1.token, { heartRate: 71, patient: p2.user?._id || p2.data?._id, _id: '000000000000000000000000' });
        check('extra fields in the request are ignored', unsafe.status === 201 && unsafe.data.id !== '000000000000000000000000');

        console.log('\n-- reading them back');
        await call('POST', '/vitals', p1.token, { heartRate: 80, takenAt: ago(20) });
        await call('POST', '/vitals', p1.token, { heartRate: 90, takenAt: ago(60) });
        await call('POST', '/vitals', p1.token, { heartRate: 100, takenAt: ago(200) });
        const wk = await call('GET', '/vitals', p1.token);
        const mo = await call('GET', '/vitals?days=30', p1.token);
        const q = await call('GET', '/vitals?days=90', p1.token);
        const odd = await call('GET', '/vitals?days=9999', p1.token);
        check('seven days is the default', wk.data.days === 7 && odd.data.days === 7);
        check('seven days shows only the last week', wk.data.readings.every((r) => Date.now() - new Date(r.takenAt) <= 7 * 86400000 + 5000) && wk.data.readings.length === 6, wk.data.readings.length);
        check('30 days adds the older ones', mo.data.days === 30 && mo.data.readings.length === 7, mo.data.readings.length);
        check('90 days adds more', q.data.days === 90 && q.data.readings.length === 8, q.data.readings.length);
        check('a reading from 200 days ago never appears', !q.data.readings.some((r) => r.heartRate === 100));
        check('newest first', wk.data.readings.every((r, i, a) => i === 0 || new Date(a[i - 1].takenAt) >= new Date(r.takenAt)));
        const s = wk.data.summary;
        check('latest blood pressure', s.bloodPressure.latest.systolic === 120 && s.bloodPressure.latest.diastolic === 80, s.bloodPressure);
        check('average blood pressure', s.bloodPressure.avgSystolic === 120 && s.bloodPressure.avgDiastolic === 80, s.bloodPressure);
        check('latest sugar and its timing', s.glucose.latest.value === 96 && s.glucose.latest.timing === 'fasting' && s.glucose.avg === 96, s.glucose);
        const rates = wk.data.readings.map((r) => r.heartRate).filter((n) => n !== null);
        check('average heart rate', s.heartRate.avg === Math.round(rates.reduce((a, b) => a + b, 0) / rates.length), s.heartRate);
        check('latest heart rate is the newest one', s.heartRate.latest.value === 72 || s.heartRate.latest.value === 71 || s.heartRate.latest.value === 70, s.heartRate);
        check('count matches', s.count === wk.data.readings.length);
        check('the reply is never cached', (await fetch(`${base}/vitals`, { headers: { Authorization: `Bearer ${p1.token}` } })).headers.get('cache-control') === 'no-store');

        console.log('\n-- privacy');
        const mine = await call('POST', '/vitals', p1.token, { heartRate: 111 });
        const theirs = await call('GET', '/vitals?days=90', p2.token);
        check('another patient sees nothing of it', theirs.data.readings.length === 0 && theirs.data.summary.count === 0, theirs.data);
        check('another patient cannot delete it', (await call('DELETE', `/vitals/${mine.data.id}`, p2.token)).status === 404);
        check('it is still there', (await call('GET', '/vitals', p1.token)).data.readings.some((r) => r.id === mine.data.id));
        check('a wrong id is a plain 404', (await call('DELETE', '/vitals/not-an-id', p1.token)).status === 404);
        check('an unknown id is a plain 404', (await call('DELETE', '/vitals/000000000000000000000000', p1.token)).status === 404);
        check('the owner deletes it', (await call('DELETE', `/vitals/${mine.data.id}`, p1.token)).status === 200);
        check('and it is gone', !(await call('GET', '/vitals', p1.token)).data.readings.some((r) => r.id === mine.data.id));
        check('deleting twice is a 404', (await call('DELETE', `/vitals/${mine.data.id}`, p1.token)).status === 404);

        console.log('\n-- family members');
        const kid = await call('POST', '/family', p1.token, { name: 'Aarav Sharma', relation: 'Son', age: 8 });
        const kidId = kid.data.id;
        const stranger = await call('POST', '/family', p2.token, { name: 'Zoya Khan', relation: 'Daughter', age: 5 });
        const asKid = { 'X-Member': kidId };
        check('a member starts with no readings', (await call('GET', '/vitals', p1.token, null, asKid)).data.readings.length === 0);
        const kidReading = await call('POST', '/vitals', p1.token, { heartRate: 95, systolic: 100, diastolic: 65 }, asKid);
        check('a reading can be added for a member', kidReading.status === 201, kidReading);
        const kidList = await call('GET', '/vitals', p1.token, null, asKid);
        check('it shows under the member', kidList.data.readings.length === 1 && kidList.data.readings[0].heartRate === 95, kidList.data);
        const ownAgain = await call('GET', '/vitals', p1.token);
        check('and not under the account', !ownAgain.data.readings.some((r) => r.heartRate === 95 && r.systolic === 100));
        check('a member’s reading cannot be deleted as the account', (await call('DELETE', `/vitals/${kidReading.data.id}`, p1.token)).status === 404);
        check('it can be deleted as the member', (await call('DELETE', `/vitals/${kidReading.data.id}`, p1.token, null, asKid)).status === 200);
        check('another family’s member cannot be used', (await call('GET', '/vitals', p1.token, null, { 'X-Member': stranger.data.id })).status === 403);
        check('a made-up member cannot be used', (await call('POST', '/vitals', p1.token, { heartRate: 70 }, { 'X-Member': '000000000000000000000000' })).status === 403);
        await call('POST', '/vitals', p1.token, { heartRate: 99 }, asKid);
        const removed = await call('DELETE', `/family/${kidId}`, p1.token);
        const left = await mongoose.connection.db.collection('vitals').countDocuments({ patient: new mongoose.Types.ObjectId(kidId) });
        check('a member with readings is hidden, not erased', removed.status === 200 && left === 1, { status: removed.status, left });
        check('a removed member cannot be used', (await call('GET', '/vitals', p1.token, null, asKid)).status === 403);

        console.log('\n-- limit');
        const col = mongoose.connection.db.collection('vitals');
        const owner = (await mongoose.connection.db.collection('users').findOne({ email: 'nehasharma@fixture.com' }))._id;
        const have = await col.countDocuments({ patient: owner });
        await col.insertMany(Array.from({ length: 2000 - have }, () => ({ patient: owner, heartRate: 70, takenAt: new Date(), createdAt: new Date(), updatedAt: new Date() })));
        const over = await call('POST', '/vitals', p1.token, { heartRate: 70 });
        check('the saved readings have a limit', over.status === 400 && /limit/i.test(over.message), over);
        check('another patient is not affected', (await call('POST', '/vitals', p2.token, { heartRate: 70 })).status === 201);
        const big = await call('GET', '/vitals?days=90', p1.token);
        check('a long list is cut at 500', big.data.readings.length <= 500, big.data.readings.length);

        console.log('\n-- speed limit');
        let blocked = false;
        for (let i = 0; i < 70 && !blocked; i += 1) blocked = (await call('POST', '/vitals', p2.token, { heartRate: 70 })).status === 429;
        check('too many adds in a short time are stopped', blocked);
        check('the other patient is not stopped', (await call('GET', '/vitals', p1.token)).status === 200);

        check('no server errors were logged', !/Error|TypeError|ReferenceError/.test(log), log.split('\n').filter((l) => /Error/.test(l)).slice(0, 5));
    } catch (error) {
        failed.push(`CRASH ${error.stack}`);
        console.log('CRASH', error);
    } finally {
        server.kill();
        await mongoose.connection.db.dropDatabase().catch(() => {});
        await mongoose.disconnect();
    }
    console.log(`\n${passed} passed, ${failed.length} failed`);
    failed.forEach((f) => console.log('  - ' + f));
    process.exit(failed.length ? 1 : 0);
})();
