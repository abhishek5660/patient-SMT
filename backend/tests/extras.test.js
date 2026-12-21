// Checks for donors, emergency card, health posts, video visits, reminders,
// ratings, waiting room screen and prescription verification.
// Runs the real server against a throwaway database and a pretend Twilio.
const http = require('http');
const { spawn, execFileSync } = require('child_process');
const dir = require('path').join(__dirname, '..');
const mongoose = require(dir + '/node_modules/mongoose');

const PORT = 5015;
const TWILIO_PORT = 5097;
const base = `http://localhost:${PORT}/api`;
const MONGO = `${(process.env.MONGO_TEST_URI || 'mongodb://localhost:27017').replace(/\/+$/, '')}/pms_extras_test`;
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
const call = async (method, url, token, body) => {
    const res = await fetch(base + url, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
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

        console.log('\n-- blood donors');
        const find = (token, q = 'bloodGroup=O%2B&city=shimla') => call('GET', `/donors?${q}`, token);
        check('visitor cannot search donors', (await find(null)).status === 401);
        check('nobody is listed before opting in', (await find(p2.token)).data.length === 0);
        check('cannot become a donor without blood group and city', (await call('PUT', '/users/profile', p1.token, { donorAvailable: true })).status === 400);
        check('future donation date is refused', (await call('PUT', '/users/profile', p1.token, { lastDonated: dayPlus(5) })).status === 400);
        const join = await call('PUT', '/users/profile', p1.token, { bloodGroup: 'O+', city: 'Shimla', donorAvailable: true, lastDonated: dayPlus(-100) });
        check('patient becomes a donor', join.status === 200 && join.data.donor.available === true, join);
        const found = await find(p2.token);
        check('search finds the donor, any capitals in city', found.data.length === 1 && found.data[0].phone === '9000000001' && found.data[0].city === 'Shimla', found);
        check('donor result has no email or address', found.data[0] && !('email' in found.data[0]) && !('address' in found.data[0]));
        check('other blood group finds nobody', (await find(p2.token, 'bloodGroup=A%2B&city=Shimla')).data.length === 0);
        check('other city finds nobody', (await find(p2.token, 'bloodGroup=O%2B&city=Mandi')).data.length === 0);
        check('city search is not a wildcard', (await find(p2.token, 'bloodGroup=O%2B&city=.*')).data.length === 0);
        check('search needs both filters', (await find(p2.token, 'city=Shimla')).status === 400);
        check('donor does not see themselves', (await find(p1.token)).data.length === 0);
        await call('PUT', '/users/profile', p1.token, { donorAvailable: false });
        check('opting out removes the donor', (await find(p2.token)).data.length === 0);

        console.log('\n-- emergency card');
        const card = (token, body) => call(body ? 'PUT' : 'GET', '/emergency/mine', token, body);
        const open = (code) => call('GET', `/public/emergency/${code}`, null);
        check('card starts off', (await card(p1.token)).data.enabled === false);
        check('doctor has no emergency card', (await card(doc)).status === 403);
        const made = await card(p1.token, { enabled: true, allergies: 'Penicillin', medicalConditions: 'Asthma', contactName: 'Ravi', contactPhone: '9111111111', contactRelation: 'Brother' });
        const code = made.data.code;
        check('patient turns the card on', made.status === 200 && /^[a-f0-9]{32}$/.test(code), made);
        const seen = await open(code);
        check('anyone with the code sees blood group, allergy and contact', seen.data?.bloodGroup === 'O+' && seen.data.allergies === 'Penicillin' && seen.data.contact.phone === '9111111111', seen);
        check('card shows no email, patient phone or address', !/fixture\.com|9000000001/.test(JSON.stringify(seen)));
        check('wrong code shows nothing', (await open('0'.repeat(32))).status === 404 && (await open('abc')).status === 404);
        check('saving again keeps the same code', (await card(p1.token, { enabled: true })).data.code === code);
        const renewed = (await card(p1.token, { enabled: true, newCode: true })).data.code;
        check('a new code cancels the old one', renewed !== code && (await open(code)).status === 404 && (await open(renewed)).status === 200);
        await card(p1.token, { enabled: false });
        check('turning it off closes the link', (await open(renewed)).status === 404);
        await card(p1.token, { enabled: true });
        const lists = JSON.stringify([await call('GET', '/admin/patients', admin), await call('GET', `/users/${p1._id}`, doc), await call('GET', '/auth/profile', p1.token), await call('PUT', '/users/profile', p1.token, { city: 'Shimla' })]);
        check('the card code never appears in other responses', !/emergencyCode/.test(lists));

        console.log('\n-- health camps and tips');
        const post = (token, body) => call('POST', '/admin/health-posts', token, body);
        check('patient cannot publish', (await post(p1.token, { kind: 'tip', title: 'x', details: 'y' })).status === 403);
        check('a camp needs a date', (await post(admin, { kind: 'camp', title: 'Eye camp', details: 'Free check' })).status === 400);
        check('a past date is refused', (await post(admin, { kind: 'camp', title: 'Eye camp', details: 'Free check', date: dayPlus(-1) })).status === 400);
        const camp = await post(admin, { kind: 'camp', title: 'Eye camp', details: 'Free check', date: dayPlus(3), place: 'Town hall', city: 'Shimla' });
        await post(admin, { kind: 'vaccination', title: 'Polio day', details: 'For children under 5', date: tomorrow });
        await post(admin, { kind: 'tip', title: 'Drink water', details: 'Stay hydrated' });
        const pub = await call('GET', '/public/health-posts', null);
        check('anyone sees camps soonest first, and tips', pub.data.events.map((e) => e.title).join() === 'Polio day,Eye camp' && pub.data.tips.length === 1, pub);
        check('admin deletes a post', (await call('DELETE', `/admin/health-posts/${camp.data.id}`, admin)).status === 200);
        check('deleting it twice says not found', (await call('DELETE', `/admin/health-posts/${camp.data.id}`, admin)).status === 404);

        console.log('\n-- video visits');
        await call('PUT', '/users/profile', doc, { availableSlots: ALL.map((day) => ({ day, startTime: '00:00', endTime: '23:55' })), slotMinutes: 5 });
        const soon = (minutes) => new Date(Math.ceil((Date.now() + minutes * 60000) / 300000) * 300000).toISOString();
        const video = await call('POST', '/appointments', p1.token, { doctorId: d1._id, appointmentDate: at(tomorrow, '10:00'), reason: 'Fever', mode: 'video' });
        check('patient books a video visit', video.status === 201 && video.data.mode === 'video' && !video.data.videoRoom, video);
        const clinic = await call('POST', '/appointments', p2.token, { doctorId: d1._id, appointmentDate: at(tomorrow, '10:05'), reason: 'Cough' });
        check('visits are clinic visits unless asked', clinic.data.mode === 'in_person');
        const joinAs = (token, id = video.data._id) => call('GET', `/appointments/${id}/join`, token);
        const mine = await joinAs(p1.token);
        check('patient gets a video link', /^https:\/\/meet\.jit\.si\/MedCare-[a-f0-9]{32}$/.test(mine.data?.url), mine);
        check('doctor gets the same link', (await joinAs(doc)).data?.url === mine.data?.url);
        check('another patient does not', (await joinAs(p2.token)).status === 404);
        check('another doctor does not', (await joinAs(d2.token)).status === 404);
        check('admin and visitors do not', (await joinAs(admin)).status === 403 && (await joinAs(null)).status === 401);
        check('clinic visit has no link', (await joinAs(p2.token, clinic.data._id)).status === 404);
        check('room name is not in appointment lists', !/videoRoom/.test(JSON.stringify([await call('GET', '/appointments', p1.token), await call('GET', '/appointments', admin), await call('GET', '/doctor/appointments', doc), await call('GET', `/queue/doctor?date=${tomorrow}`, doc)])));
        check('queue shows which visit is by video', (await call('GET', '/queue/mine', p1.token)).data.visits[0]?.mode === 'video');
        check('an unknown meeting site is refused', (await call('PUT', '/users/profile', doc, { meetingLink: 'https://evil.example.com/x' })).status === 400);
        check('an http link is refused', (await call('PUT', '/users/profile', doc, { meetingLink: 'http://meet.google.com/abc' })).status === 400);
        check('doctor saves their own Meet link', (await call('PUT', '/users/profile', doc, { meetingLink: 'https://meet.google.com/abc-defg-hij' })).status === 200);
        check('that link is used for video visits', (await joinAs(p1.token)).data?.url === 'https://meet.google.com/abc-defg-hij');
        check('patients cannot read the link from the doctor list', !/meet\.google/.test(JSON.stringify([await call('GET', '/users/doctors', p2.token), await call('GET', `/users/${d1._id}`, p2.token), await call('GET', '/public/doctors', null)])));
        check('doctor can read it back', (await call('GET', '/users/meeting-link', doc)).data.meetingLink === 'https://meet.google.com/abc-defg-hij');
        await call('PUT', `/appointments/${video.data._id}`, p1.token, { status: 'cancelled' });
        check('cancelled visit cannot be joined', (await joinAs(p1.token)).status === 400);

        console.log('\n-- prescriptions, reminders, verification');
        check('frequency words are understood', timesFor('1-0-1').join() === '08:00,20:00' && timesFor('TDS').length === 3 && timesFor('SOS').length === 0 && daysFor('2 weeks') === 14);
        const medicines = [{ name: 'Paracetamol', dosage: '500mg', frequency: '1-0-1', duration: '5 Days' }, { name: 'Vitamin D', dosage: '1 tab', frequency: 'once daily', duration: '2 days' }];
        check('past follow-up date is refused', (await call('POST', '/prescriptions', doc, { patientId: p1._id, medicines, followUpDate: dayPlus(-1) })).status === 400);
        const rx = await call('POST', '/prescriptions', doc, { patientId: p1._id, medicines, notes: 'After food', followUpDate: dayPlus(7) });
        check('doctor writes a prescription with a follow-up date', rx.status === 201 && rx.data.followUpDate === dayPlus(7), rx);
        const list = (await call('GET', '/prescriptions', p1.token)).data;
        check('patient sees times and end date', list[0].schedule[0].times.join() === '08:00,20:00' && list[0].schedule[0].until === dayPlus(4) && list[0].reminders === true, list[0].schedule);
        const verifyCode = list[0].verifyCode;
        const checked = await call('GET', `/public/verify/${verifyCode}`, null);
        check('anyone with the code can check the prescription', checked.data?.doctor === 'Asha Verma' && checked.data.medicines.length === 2, checked);
        check('the patient name is masked', checked.data?.patient === 'N*** S*****' && !/Neha|Sharma|9000000001/.test(JSON.stringify(checked)), checked.data?.patient);
        check('a made-up code is not genuine', (await call('GET', `/public/verify/${'a'.repeat(32)}`, null)).status === 404);
        const Prescription = require(dir + '/models/Prescription');
        await Prescription.collection.insertOne({ patient: new mongoose.Types.ObjectId(p2._id), doctor: new mongoose.Types.ObjectId(d1._id), medicines, date: new Date() });
        const old = (await call('GET', '/prescriptions', p2.token)).data[0];
        check('an older prescription gets a code, without reminders', /^[a-f0-9]{32}$/.test(old.verifyCode) && !old.reminders && (await call('GET', '/prescriptions', p2.token)).data[0].verifyCode === old.verifyCode, old);

        const notes = async (token) => (await call('GET', '/notifications', token)).list.filter((n) => /Medicine reminder|Follow-up|दवा/.test(n.title));
        sent.length = 0;
        const clock = (day, hhmm) => new Date(at(day, hhmm)).getTime();
        await tick(clock(tomorrow, '07:50'));
        check('nothing before the time', (await notes(p1.token)).length === 0);
        await Promise.all([tick(clock(tomorrow, '08:05')), tick(clock(tomorrow, '08:05'))]);
        const morning = await notes(p1.token);
        check('one morning reminder even if checked twice at once', morning.length === 1 && /Paracetamol/.test(morning[0].message) && !/Vitamin/.test(morning[0].message), morning);
        await tick(clock(tomorrow, '09:10'));
        check('once-daily medicine has its own time', (await notes(p1.token)).length === 2);
        await tick(clock(tomorrow, '23:00'));
        check('a long-missed time is not sent late', (await notes(p1.token)).length === 2);
        await sleep(300);
        check('reminder also goes by SMS', sent.some((s) => /Paracetamol/.test(s.Body)), sent);
        check('the old prescription stays quiet', (await notes(p2.token)).length === 0);
        await tick(clock(dayPlus(6), '09:05'));
        check('follow-up reminder the day before', (await notes(p1.token)).some((n) => n.title === 'Follow-up visit tomorrow'), await notes(p1.token));
        await tick(clock(dayPlus(7), '09:05'));
        check('and on the day', (await notes(p1.token)).some((n) => n.title === 'Follow-up visit today'));
        const before = (await notes(p1.token)).length;
        await tick(clock(dayPlus(8), '08:05'));
        check('nothing after the course has ended', (await notes(p1.token)).length === before);
        check('another patient cannot switch my reminders', (await call('PUT', `/prescriptions/${list[0]._id}/reminders`, p2.token, { on: false })).status === 404);
        check('patient switches reminders off', (await call('PUT', `/prescriptions/${list[0]._id}/reminders`, p1.token, { on: false })).status === 200);
        await tick(clock(dayPlus(2), '08:05'));
        check('no reminder once switched off', (await notes(p1.token)).length === before);

        console.log('\n-- ratings');
        const visit = await call('POST', '/appointments', p2.token, { doctorId: d1._id, appointmentDate: soon(10), reason: 'Checkup' });
        const rate = (token, body) => call('POST', '/reviews', token, body);
        check('cannot rate before the visit is done', (await rate(p2.token, { appointmentId: visit.data._id, rating: 5 })).status === 400, visit);
        await call('PUT', `/appointments/${visit.data._id}`, doc, { status: 'completed' });
        check('stars must be 1 to 5', (await rate(p2.token, { appointmentId: visit.data._id, rating: 9 })).status === 400);
        check('someone else cannot rate my visit', (await rate(p1.token, { appointmentId: visit.data._id, rating: 1 })).status === 404);
        check('patient rates the visit', (await rate(p2.token, { appointmentId: visit.data._id, rating: 4, comment: 'Very patient' })).status === 200);
        await rate(p2.token, { appointmentId: visit.data._id, rating: 5, comment: 'Great' });
        const own = (await call('GET', '/reviews/mine', p2.token)).data;
        check('rating again replaces it', own.length === 1 && own[0].rating === 5, own);
        const score = (await call('GET', '/public/doctors', null)).data.find((d) => d.id === d1._id);
        check('public list shows the average, not the comment', score.rating.average === 5 && score.rating.count === 1 && !JSON.stringify(score).includes('Great'), score);
        const feedback = (await call('GET', '/reviews/doctor', doc)).data;
        check('doctor reads feedback without names', feedback.count === 1 && feedback.reviews[0].comment === 'Great' && !/Imran|patient/i.test(JSON.stringify(feedback)), feedback);
        check('patients cannot read the comments', (await call('GET', '/reviews/doctor', p1.token)).status === 403);

        console.log('\n-- waiting room screen');
        const live = await call('POST', '/appointments', p1.token, { doctorId: d1._id, appointmentDate: soon(20), reason: 'Today' });
        await call('POST', '/queue/call-next', doc, {});
        const screen = await call('GET', '/public/display', null);
        const row = screen.data.find((d) => d.id === d1._id);
        check('screen shows the number being served', /^\d{3}$/.test(row?.nowServing) && live.status === 201, screen);
        check('screen never shows names or reasons of patients', !/Neha|Imran|Fever|Today|900000000/.test(JSON.stringify(screen)));
        await call('PUT', `/admin/doctors/${d1._id}/approval`, admin, { isApproved: false });
        check('a hidden doctor leaves the screen', (await call('GET', '/public/display', null)).data.length === 0);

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
