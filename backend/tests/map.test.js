// Checks for the clinic location, camp pins and place search, with a pretend map service.
// Runs the real server against a throwaway database and a pretend Twilio.
const http = require('http');
const { spawn, execFileSync } = require('child_process');
const dir = require('path').join(__dirname, '..');
const mongoose = require(dir + '/node_modules/mongoose');

const PORT = 5017;
const TWILIO_PORT = 5095;
const base = `http://localhost:${PORT}/api`;
const MONGO = `${(process.env.MONGO_TEST_URI || 'mongodb://localhost:27017').replace(/\/+$/, '')}/pms_map_test`;
const password = `Fixture-${Math.random().toString(36).slice(2, 10)}-9A`;
const SID = 'ACtest0000000000000000000000000000';
const AUTH = 'fixture-auth-token';
const env = {
    ...process.env, MONGO_URI: MONGO, PORT: String(PORT), NODE_ENV: 'development', JWT_SECRET: 'extras-test-secret',
    QUEUE_TICK_MS: '400', BREVO_API_KEY: '', CLINIC_TIMEZONE: 'Asia/Kolkata',
    TWILIO_ACCOUNT_SID: SID, TWILIO_AUTH_TOKEN: AUTH, TWILIO_SMS_FROM: '+15005550006',
    TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', TWILIO_API_BASE: `http://localhost:${TWILIO_PORT}`, GEOCODE_URL: 'http://localhost:5094/search'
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

// A pretend map search that remembers what it was asked
const asked = [];
let down = false;
const maps = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    asked.push({ q: url.searchParams.get('q'), agent: req.headers['user-agent'], at: Date.now() });
    if (down) { res.writeHead(500); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(/nowhere/i.test(url.searchParams.get('q')) ? [] : [{ lat: '32.1095', lon: '76.5359', display_name: 'Palampur, Himachal' }]));
});

(async () => {
    await new Promise((r) => twilio.listen(TWILIO_PORT, r));
    await new Promise((r) => maps.listen(5094, r));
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

        console.log('\n-- clinic location');
        const empty = await call('GET', '/public/clinic', null);
        check('anyone can read it, empty at first', empty.status === 200 && empty.data.lat === null && empty.data.address === '', empty);
        const good = { name: 'MedCare Clinic', address: 'Main Bazaar, Palampur', phone: '01894 230000', lat: 32.109549, lng: 76.535953 };
        check('visitor cannot set it', (await call('PUT', '/admin/clinic', null, good)).status === 401);
        check('patient cannot set it', (await call('PUT', '/admin/clinic', p1.token, good)).status === 403);
        check('doctor cannot set it', (await call('PUT', '/admin/clinic', doc, good)).status === 403);
        check('latitude out of range is refused', (await call('PUT', '/admin/clinic', admin, { ...good, lat: 200 })).status === 400);
        check('half a location is refused', (await call('PUT', '/admin/clinic', admin, { ...good, lng: null })).status === 400);
        check('a link cannot be used as a phone number', (await call('PUT', '/admin/clinic', admin, { ...good, phone: 'javascript:alert(1)' })).status === 400);
        check('admin saves the location', (await call('PUT', '/admin/clinic', admin, good)).status === 200);
        const shown = await call('GET', '/public/clinic?again=1', null);
        check('visitor sees it', shown.data.lat === 32.109549 && shown.data.name === 'MedCare Clinic' && !('updatedBy' in shown.data), shown);
        await call('PUT', '/admin/clinic', admin, { ...good, lat: null, lng: null });
        check('the pin can be removed', (await call('GET', '/public/clinic?again=2', null)).data.lat === null);
        check('there is only one clinic record', (await mongoose.connection.db.collection('clinics').countDocuments()) === 1);

        console.log('\n-- camp pins');
        const post = { kind: 'camp', title: 'Eye camp', details: 'Free', date: dayPlus(3), place: 'Panchayat Ghar', city: 'Palampur' };
        const pinned = await call('POST', '/admin/health-posts', admin, { ...post, lat: 32.1, lng: 76.5 });
        check('a camp keeps its pin', pinned.status === 201 && pinned.data.lat === 32.1 && pinned.data.lng === 76.5, pinned);
        const plain = await call('POST', '/admin/health-posts', admin, post);
        check('a camp works without a pin', plain.status === 201 && plain.data.lat === null, plain);
        check('a wrong pin is refused', (await call('POST', '/admin/health-posts', admin, { ...post, lat: 'abc', lng: 2 })).status === 400);
        const listed = (await call('GET', '/public/health-posts', null)).data.events;
        check('visitors get the pin', listed.some((e) => e.lat === 32.1));

        console.log('\n-- place search');
        check('visitor cannot search places', (await call('GET', '/places/find?q=Palampur', null)).status === 401);
        const found = await call('GET', '/places/find?q=Palampur', p1.token);
        check('a place is found', found.status === 200 && found.data.lat === 32.1095 && found.data.lng === 76.5359, found);
        check('the service is told only the app name', asked[0].agent === 'MedCare-clinic-app/1.0', asked[0]);
        await call('GET', '/places/find?q=%20palampur%20', p2.token);
        check('the same place is asked only once', asked.length === 1, asked.map((a) => a.q));
        await Promise.all([call('GET', '/places/find?q=Mandi', p1.token), call('GET', '/places/find?q=Kullu', p1.token)]);
        check('never more than one question a second', asked.length === 3 && asked[2].at - asked[1].at >= 1000, asked.map((a) => a.at));
        check('unknown place gives an empty answer', (await call('GET', '/places/find?q=Nowhere', p1.token)).data === null);
        check('too short is refused', (await call('GET', '/places/find?q=a', p1.token)).status === 400);
        down = true;
        check('a broken map service is reported politely', (await call('GET', '/places/find?q=Shimla', p1.token)).status === 502);
        down = false;
        check('and tried again next time', (await call('GET', '/places/find?q=Shimla', p1.token)).data?.lat === 32.1095);
        log = log.replace(/Place search failed.*\n/g, '');

        check('no server errors were logged', !/Error|TypeError|ReferenceError/.test(log.replace(/Twilio 400: The number is not valid/g, '')), log.split('\n').filter((l) => /Error/.test(l)).slice(0, 5));
    } catch (error) {
        failed.push(`CRASH ${error.stack}`);
        console.log('CRASH', error);
    } finally {
        server.kill();
        twilio.close();
        maps.close();
        await mongoose.connection.db.dropDatabase().catch(() => {});
        await mongoose.disconnect();
    }
    console.log(`\n${passed} passed, ${failed.length} failed`);
    failed.forEach((f) => console.log('  - ' + f));
    process.exit(failed.length ? 1 : 0);
})();
