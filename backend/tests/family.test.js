// Checks for family members and reception walk-in tokens.
// Runs the real server against a throwaway database and a pretend Twilio.
const http = require('http');
const { spawn, execFileSync } = require('child_process');
const dir = require('path').join(__dirname, '..');
const mongoose = require(dir + '/node_modules/mongoose');

const PORT = 5016;
const TWILIO_PORT = 5096;
const base = `http://localhost:${PORT}/api`;
const MONGO = `${(process.env.MONGO_TEST_URI || 'mongodb://localhost:27017').replace(/\/+$/, '')}/pms_family_test`;
const password = `Fixture-${Math.random().toString(36).slice(2, 10)}-9A`;
const SID = 'ACtest0000000000000000000000000000';
const AUTH = 'fixture-auth-token';
const env = {
    ...process.env, MONGO_URI: MONGO, PORT: String(PORT), NODE_ENV: 'development', JWT_SECRET: 'extras-test-secret',
    QUEUE_TICK_MS: '400', BREVO_API_KEY: '', CLINIC_TIMEZONE: 'Asia/Kolkata',
    TWILIO_ACCOUNT_SID: SID, TWILIO_AUTH_TOKEN: AUTH, TWILIO_SMS_FROM: '+15005550006',
    TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', TWILIO_API_BASE: `http://localhost:${TWILIO_PORT}`
};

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
    return { status: res.status, ...data, list: Array.isArray(data) ? data : undefined };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dayPlus = (n) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() + n * 86400000));
const at = (day, hhmm) => new Date(`${day}T${hhmm}:00+05:30`).toISOString();
const weekday = (day) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(`${day}T00:00:00Z`).getUTCDay()];
const ALL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// A pretend Twilio that remembers what it was asked to send
const sent = [];
let refuse = null;
const twilio = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
        const form = Object.fromEntries(new URLSearchParams(body));
        sent.push({ url: req.url, auth: req.headers.authorization, ...form });
        if (refuse && form.To.includes(refuse)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ message: 'The number is not valid' }));
        }
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ sid: 'SM1' }));
    });
});

(async () => {
    await new Promise((r) => twilio.listen(TWILIO_PORT, r));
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
        Object.assign(process.env, env);
        require(dir + '/models/User');
        const { tick, timesFor, daysFor } = require(dir + '/utils/reminders');
        const reg = async (name, role, extra = {}) => {
            const slug = name.toLowerCase().replace(/\W+/g, '');
            const r = await call('POST', '/auth/register', null, { name, email: `${slug}@fixture.com`, password, role, gender: 'Female', age: 30, ...extra });
            return { ...r, email: `${slug}@fixture.com` };
        };
        const p1 = await reg('Neha Sharma', 'patient', { phone: '9000000001' });
        const p2 = await reg('Imran Khan', 'patient', { phone: '9000000002' });
        const d1 = (await call('POST', '/admin/doctors', admin, { name: 'Asha Verma', email: 'asha@fixture.com', password, specialization: 'Cardiology', experience: 6, consultationFee: 120, qualifications: 'MBBS' })).data;
        const doc = (await call('POST', '/auth/login', null, { email: 'asha@fixture.com', password })).token;
        const d2 = await reg('Ravi Mehta', 'doctor');
        const today = dayPlus(0);
        const tomorrow = dayPlus(1);

        const as = (id) => ({ 'X-Member': id });
        const d1id = d1._id || d1.id;
        const slot = async (who, extra) => {
            for (let n = 0; n < 6; n += 1) {
                const r = await call('GET', `/appointments/slots?doctorId=${d1id}&date=${dayPlus(n)}`, who, null, extra);
                const free = (r.data?.slots || []).find((s) => s.available);
                if (free) return free.startsAt;
            }
        };

        console.log('\n-- family members');
        check('visitor cannot add a family member', (await call('POST', '/family', null, { name: 'X', relation: 'Son' })).status === 401);
        check('doctor cannot add a family member', (await call('POST', '/family', doc, { name: 'X', relation: 'Son' })).status === 403);
        check('name is required', (await call('POST', '/family', p1.token, { name: ' ', relation: 'Son' })).status === 400);
        check('relation must be from the list', (await call('POST', '/family', p1.token, { name: 'X', relation: 'Boss' })).status === 400);
        check('age must be sensible', (await call('POST', '/family', p1.token, { name: 'X', relation: 'Son', age: 500 })).status === 400);
        const added = await call('POST', '/family', p1.token, { name: 'Kamla Devi', relation: 'Mother', age: 64, gender: 'Female', bloodGroup: 'B+', role: 'admin' });
        check('a family member is added', added.status === 201 && added.data.name === 'Kamla Devi', added);
        const mum = added.data.id;
        const User = mongoose.model('User');
        const stored = await User.findById(mum).lean();
        check('the record is a patient, never another role', stored.role === 'patient' && String(stored.managedBy) === String(p1._id));
        check('it has no real email and the holder phone', stored.email.endsWith('@no-login.invalid') && stored.phone === '9000000001');
        check('each account lists only its own family', (await call('GET', '/family', p1.token)).data.length === 1 && (await call('GET', '/family', p2.token)).data.length === 0);
        check('another account cannot edit them', (await call('PUT', `/family/${mum}`, p2.token, { name: 'Hack', relation: 'Son' })).status === 404);
        check('another account cannot remove them', (await call('DELETE', `/family/${mum}`, p2.token)).status === 404);

        console.log('\n-- acting for a family member');
        const stolen = await call('GET', '/appointments', p2.token, null, as(mum));
        check('another account cannot read their records', stolen.status === 403 && stolen.code === 'NOT_FAMILY', stolen);
        check('a made-up id is refused, not ignored', (await call('GET', '/appointments', p1.token, null, as('abc'))).status === 403);
        check('cannot act for an ordinary other patient', (await call('GET', '/appointments', p1.token, null, as(p2._id))).status === 403);
        const booked = await call('POST', '/appointments', p1.token, { doctorId: d1id, appointmentDate: await slot(p1.token, as(mum)), reason: 'Knee pain', mode: 'video' }, as(mum));
        check('a visit is booked for the member', booked.status === 201 && String(booked.data.patient) === mum, booked);
        check('the member sees it', (await call('GET', '/appointments', p1.token, null, as(mum))).data.length === 1);
        check('the account holder own list stays empty', (await call('GET', '/appointments', p1.token)).data.length === 0);
        check('the token screen shows the member', (await call('GET', '/queue/mine', p1.token, null, as(mum))).data.visits.length === 1);
        check('the video link works for the member', (await call('GET', `/appointments/${booked.data._id}/join`, p1.token, null, as(mum))).status === 200);
        check('but not for another account', (await call('GET', `/appointments/${booked.data._id}/join`, p2.token)).status === 404);
        const alerts = (await call('GET', '/notifications', p1.token)).list || [];
        check('booking alert reaches the holder with the member name', alerts.some((n) => n.title.startsWith('Kamla Devi: ')), alerts.map((n) => n.title));
        await sleep(400);
        check('SMS goes to the holder number and names the member', sent.some((m) => m.To === '+919000000001' && /Kamla Devi: /.test(m.Body)), sent.map((m) => [m.To, m.Body]));
        const byPhone = await call('POST', '/public/token-status', null, { phone: '9000000001' });
        // The lookup lists today's tokens only; late in the day the first free slot is tomorrow
        const bookedToday = (await mongoose.connection.collection('appointments').findOne({ _id: new mongoose.Types.ObjectId(booked.data._id) }))?.token?.day === today;
        check('phone lookup finds the member token', bookedToday ? byPhone.data.length === 1 : byPhone.data.length === 0, byPhone);
        const profile = await call('PUT', '/users/profile', p1.token, { name: 'Neha S' }, as(mum));
        check('profile changes never touch the member', profile.status === 200 && (await User.findById(mum).lean()).name === 'Kamla Devi' && profile.data.name === 'Neha S');
        check('sign-in details stay the account ones', (await call('GET', '/auth/profile', p1.token, null, as(mum))).email === p1.email);
        check('alerts stay the account ones', (await call('GET', '/notifications', p1.token, null, as(mum))).status === 200);
        await call('PUT', '/users/profile', p1.token, { phone: '9000000009' });
        check('a new phone number carries over to the family', (await User.findById(mum).lean()).phone === '9000000009');

        console.log('\n-- doctor and admin see the member');
        const patients = (await call('GET', '/doctor/patients', doc)).data;
        check('doctor sees the member without the made-up email', patients.some((x) => x.name === 'Kamla Devi' && x.email === ''), patients.map((x) => [x.name, x.email]));
        const all = (await call('GET', '/admin/patients', admin)).data;
        check('admin list hides the made-up email', all.filter((x) => x.managedBy).every((x) => x.email === ''));
        const rx = await call('POST', '/prescriptions', doc, { patientId: mum, medicines: [{ name: 'Calcium', dosage: '500mg', frequency: '1-0-0', duration: '5 Days' }] });
        check('doctor writes a prescription for the member', rx.status === 201, rx);
        check('it shows for the member only', (await call('GET', '/prescriptions', p1.token, null, as(mum))).data.length === 1 && (await call('GET', '/prescriptions', p1.token)).data.length === 0);
        check('member emergency card carries their own name', (await call('PUT', '/emergency/mine', p1.token, { bloodGroup: 'B+', enabled: true }, as(mum))).data.name === 'Kamla Devi');

        console.log('\n-- removing a member');
        const blocked = await call('DELETE', `/family/${mum}`, p1.token);
        check('not while a visit is coming up', blocked.status === 400, blocked);
        await call('PUT', `/appointments/${booked.data._id}`, p1.token, { status: 'cancelled' }, as(mum));
        check('removed once visits are cancelled', (await call('DELETE', `/family/${mum}`, p1.token)).status === 200);
        const kept = await User.findById(mum).select('+emergencyCode').lean();
        check('medical history is kept, emergency card switched off', kept && kept.familyRemoved === true && !kept.emergencyCode);
        check('no longer listed or usable', (await call('GET', '/family', p1.token)).data.length === 0 && (await call('GET', '/appointments', p1.token, null, as(mum))).status === 403);
        const blank = (await call('POST', '/family', p1.token, { name: 'Chotu', relation: 'Son', age: '' })).data;
        await call('DELETE', `/family/${blank.id}`, p1.token);
        check('a member with no history is deleted', (await User.findById(blank.id)) === null);
        for (let i = 0; i < 10; i += 1) await call('POST', '/family', p2.token, { name: `Member ${i}`, relation: 'Other' });
        check('at most ten members', (await call('POST', '/family', p2.token, { name: 'Eleventh', relation: 'Other' })).status === 400);

        console.log('\n-- walk-in tokens');
        const walk = (token, body) => call('POST', '/admin/walk-in', token, body);
        const base1 = { name: 'Ramu Ram', phone: '98765 00011', age: 55, gender: 'Male', doctorId: d1id };
        check('visitor cannot give tokens', (await walk(null, base1)).status === 401);
        check('patient cannot give tokens', (await walk(p1.token, base1)).status === 403);
        check('doctor cannot use the admin counter', (await walk(doc, base1)).status === 403);
        check('name is required', (await walk(admin, { ...base1, name: '' })).status === 400);
        check('short phone number is refused', (await walk(admin, { ...base1, phone: '12345' })).status === 400);
        check('doctor is required', (await walk(admin, { ...base1, doctorId: 'x' })).status === 400);
        sent.length = 0;
        const first = await walk(admin, base1);
        check('a token is given', first.status === 201 && /^\d{3}$/.test(first.data.token) && first.data.doctor === 'Asha Verma', first);
        await sleep(400);
        check('SMS goes to the walk-in number', sent.some((m) => m.To === '+919876500011'), sent.map((m) => m.To));
        const again = await walk(admin, { ...base1, name: ' ramu ram ' });
        check('the same person is not given two tokens', again.status === 200 && again.data.repeat === true && again.data.token === first.data.token, again);
        const [a, b] = await Promise.all([walk(admin, { name: 'Sita', doctorId: d1id, phone: '9876500022' }), walk(admin, { name: 'Sita', doctorId: d1id, phone: '9876500022' })]);
        check('a double click gives one token', a.data.token === b.data.token && (await User.countDocuments({ name: 'Sita' })) === 1, [a, b]);
        const nophone = await walk(admin, { name: 'No Phone', doctorId: d1id });
        check('works without a phone', nophone.status === 201 && nophone.data.token !== first.data.token, nophone);
        const queueNow = (await call('GET', '/queue/doctor', doc)).data.items;
        check('walk-ins are in the doctor queue', ['Ramu Ram', 'Sita', 'No Phone'].every((n) => queueNow.some((i) => i.patient.name === n)), queueNow.map((i) => i.patient.name));
        const next = await call('POST', '/queue/call-next', doc, {});
        check('doctor can call them', next.status === 200, next);
        const screen = JSON.stringify((await call('GET', '/public/display', null)).data);
        check('waiting screen shows numbers, no names', !/Ramu|Sita|No Phone/.test(screen), screen);
        const activity = (await call('GET', '/queue/admin/log', admin)).data;
        check('counter tokens are in the activity log', activity.some((e) => e.action === 'walk-in token'));
        const record = await User.findOne({ name: 'Ramu Ram' }).lean();
        check('walk-in record cannot be used to sign in', (await call('POST', '/auth/login', null, { email: record.email, password })).status === 401);
        const own = await walk(admin, { name: 'Imran Khan', phone: '9000000002', doctorId: d1id });
        check('an existing patient keeps their own record', own.status === 201 && (await User.countDocuments({ name: 'Imran Khan' })) === 1 && (await call('GET', '/appointments', p2.token)).data.length === 1, own);

        check('no server errors were logged', !/Error|TypeError|ReferenceError/.test(log.replace(/Twilio 400: The number is not valid/g, '')), log.split('\n').filter((l) => /Error/.test(l)).slice(0, 5));
    } catch (error) {
        failed.push(`CRASH ${error.stack}`);
        console.log('CRASH', error);
    } finally {
        server.kill();
        twilio.close();
        await mongoose.connection.db.dropDatabase().catch(() => {});
        await mongoose.disconnect();
    }
    console.log(`\n${passed} passed, ${failed.length} failed`);
    failed.forEach((f) => console.log('  - ' + f));
    process.exit(failed.length ? 1 : 0);
})();
