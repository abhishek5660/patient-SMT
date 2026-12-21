// Checks for time slots, SMS/WhatsApp alerts, Hindi alerts and the public pages.
// Runs the real server against a throwaway database and a pretend Twilio.
const http = require('http');
const { spawn, execFileSync } = require('child_process');
const dir = require('path').join(__dirname, '..');
const mongoose = require(dir + '/node_modules/mongoose');

const PORT = 5014;
const TWILIO_PORT = 5098;
const base = `http://localhost:${PORT}/api`;
const MONGO = `${(process.env.MONGO_TEST_URI || 'mongodb://localhost:27017').replace(/\/+$/, '')}/pms_features_test`;
const password = `Fixture-${Math.random().toString(36).slice(2, 10)}-9A`;
const SID = 'ACtest0000000000000000000000000000';
const AUTH = 'fixture-auth-token';
const env = {
    ...process.env, MONGO_URI: MONGO, PORT: String(PORT), NODE_ENV: 'development', JWT_SECRET: 'features-test-secret',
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

        const doctor = async (n, name) => {
            const made = await call('POST', '/admin/doctors', admin, { name, email: `doc${n}@fixture.com`, password, specialization: 'Cardiology', experience: 8, consultationFee: 400, qualifications: 'MD' });
            const token = (await call('POST', '/auth/login', null, { email: `doc${n}@fixture.com`, password })).token;
            return { id: made.data._id, token };
        };
        const patient = async (n, name, phone) => {
            const r = await call('POST', '/auth/register', null, { name, email: `pat${n}@fixture.com`, password, role: 'patient', gender: 'Female', phone });
            if (phone) await call('PUT', '/users/profile', r.token, { phone });
            return { id: r._id, token: r.token, name };
        };
        const book = (p, doc, when, reason = 'Checkup') => call('POST', '/appointments', p.token, { doctorId: doc.id, appointmentDate: when, reason });
        const slots = async (p, doc, day, extra = '') => (await call('GET', `/appointments/slots?doctorId=${doc.id}&date=${day}${extra}`, p.token));
        const free = (res) => res.data.slots.filter((s) => s.available).map((s) => s.time);

        const d1 = await doctor(1, 'Asha Verma');   // sets her own hours
        const d2 = await doctor(2, 'Ravi Mehta');   // never sets hours
        const d3 = await doctor(3, 'Open Allday');  // open all day, for "today" checks
        const A = await patient('a', 'Patient Alpha', '98765 43210');
        const B = await patient('b', 'Patient Bravo', '+91 91234-56789');
        const C = await patient('c', 'Patient Charlie', '');
        const D = await patient('d', 'Patient Delta', '90000 11111');
        const E = await patient('e', 'Patient Echo', '90000 22222');
        const F = await patient('f', 'Patient Foxtrot', '90000 33333');

        // ---------- Doctor sets hours ----------
        const day1 = dayPlus(1);
        const closedDay = dayPlus(2);
        const openDays = ALL.filter((d) => d !== weekday(closedDay));
        check('doctor rejects an end time before the start', (await call('PUT', '/users/profile', d1.token, { availableSlots: [{ day: 'Mon', startTime: '12:00', endTime: '10:00' }] })).status === 400);
        check('doctor rejects an unknown day', (await call('PUT', '/users/profile', d1.token, { availableSlots: [{ day: 'Funday', startTime: '10:00', endTime: '12:00' }] })).status === 400);
        check('doctor rejects a visit of 3 minutes', (await call('PUT', '/users/profile', d1.token, { slotMinutes: 3 })).status === 400);
        check('patients cannot set doctor hours', (await call('PUT', '/users/profile', A.token, { slotMinutes: 10, availableSlots: [{ day: 'Mon', startTime: '10:00', endTime: '12:00' }] })).status === 200
            && (await call('GET', '/auth/profile', A.token)).slotMinutes === undefined);
        const set = await call('PUT', '/users/profile', d1.token, { slotMinutes: 30, availableSlots: openDays.map((day) => ({ day, startTime: '10:00', endTime: '12:00' })) });
        check('doctor saves hours and visit length', set.status === 200 && set.data.slotMinutes === 30 && set.data.availableSlots.length === 6, set);
        await call('PUT', '/users/profile', d3.token, { slotMinutes: 5, availableSlots: ALL.map((day) => ({ day, startTime: '00:00', endTime: '23:55' })) });

        // ---------- Slots ----------
        const s1 = await slots(A, d1, day1);
        check('slots: four half-hour slots from 10:00 to 12:00', s1.status === 200 && s1.data.slots.map((s) => s.time).join() === '10:00,10:30,11:00,11:30', s1);
        check('slots: all free, 30 minutes long', free(s1).length === 4 && s1.data.slotMinutes === 30);
        check('slots: times are on the clinic clock (IST)', s1.data.slots[0].startsAt === at(day1, '10:00'), s1.data.slots[0]);
        const closed = await slots(A, d1, closedDay);
        check('slots: a day with no hours is closed', closed.data.closed === true && closed.data.slots.length === 0 && closed.data.weekdays.length === 6, closed);
        check('slots: no doctor is refused', (await call('GET', `/appointments/slots?date=${day1}`, A.token)).status === 400);
        check('slots: unknown doctor is refused', (await call('GET', `/appointments/slots?doctorId=${A.id}&date=${day1}`, A.token)).status === 404);
        check('slots: past day is refused', (await slots(A, d1, dayPlus(-1))).status === 400);
        check('slots: nonsense date is refused', (await slots(A, d1, 'tomorrow')).status === 400);
        check('slots: far future is refused', (await slots(A, d1, dayPlus(400))).status === 400);
        check('slots: sign-in is required', (await fetch(`${base}/appointments/slots?doctorId=${d1.id}&date=${day1}`)).status === 401);

        const d2day = await slots(A, d2, day1);
        check('default hours: 09:00-17:00 every day, 15-minute visits (32)', d2day.data.slots.length === 32 && d2day.data.slots[0].time === '09:00' && d2day.data.slots.at(-1).time === '16:45', d2day.data.slots.length);

        // ---------- Booking ----------
        const first = await book(A, d1, at(day1, '10:00'));
        check('booking a free slot works', first.status === 201 && first.ticket.token === 1, first);
        const offGrid = await book(B, d1, at(day1, '10:10'));
        check('a time between slots is refused', offGrid.status === 409 && /available time slots/i.test(offGrid.message), offGrid);
        const outside = await book(B, d1, at(day1, '15:00'));
        check('a time outside the hours is refused', outside.status === 409, outside);
        const closedTry = await book(B, d1, at(closedDay, '10:00'));
        check('a closed day is refused', closedTry.status === 409, closedTry);
        const taken = await book(B, d1, at(day1, '10:00'));
        check('a taken slot is refused', taken.status === 409 && /taken/i.test(taken.message), taken);
        check('the slot list shows it taken', free(await slots(B, d1, day1)).join() === '10:30,11:00,11:30');
        const pastToday = await book(B, d3, new Date(Date.now() - 3600000).toISOString());
        check('a slot that has passed is refused', pastToday.status === 409 || pastToday.status === 400, pastToday);

        // The same slot, tried by five people at once: exactly one wins
        const crowd = [B, C, D, E, F];
        const race = await Promise.all(crowd.map((p) => book(p, d1, at(day1, '10:30'))));
        check('five people, one slot: exactly one booking', race.filter((r) => r.status === 201).length === 1 && race.filter((r) => r.status === 409).length === 4, race.map((r) => r.status));
        const winnerIndex = race.findIndex((r) => r.status === 201);
        const winner = crowd[winnerIndex];
        const others = crowd.filter((_, i) => i !== winnerIndex);

        // Cancelling gives the slot back
        const cancelled = await call('PUT', `/appointments/${first.data._id}`, A.token, { status: 'cancelled' });
        check('patient cancels', cancelled.status === 200);
        check('the cancelled slot is free again', free(await slots(B, d1, day1)).includes('10:00'));
        const reuse = await book(others[0], d1, at(day1, '10:00'));
        check('someone else books the freed slot', reuse.status === 201, reuse);

        // Rescheduling
        const mine = winner;
        const mineId = race[winnerIndex].data._id;
        const own = await slots(mine, d1, day1, `&excludeId=${mineId}`);
        check('rescheduling shows your own slot as free', free(own).includes('10:30'), free(own));
        const notYours = await slots(others[1], d1, day1, `&excludeId=${mineId}`);
        check("someone else's appointment is not freed for them", !free(notYours).includes('10:30'), free(notYours));
        const toTaken = await call('PUT', `/appointments/${mineId}`, mine.token, { appointmentDate: at(day1, '10:00'), reason: 'Checkup' });
        check('moving onto a taken slot is refused', toTaken.status === 409, toTaken);
        const toFree = await call('PUT', `/appointments/${mineId}`, mine.token, { appointmentDate: at(day1, '11:30'), reason: 'Checkup' });
        check('moving to a free slot works', toFree.status === 200 && toFree.data.appointmentDate === at(day1, '11:30'), toFree);
        check('the old slot is free, the new one taken', free(await slots(A, d1, day1)).join() === '10:30,11:00');
        const sameSlot = await call('PUT', `/appointments/${mineId}`, mine.token, { appointmentDate: at(day1, '11:30'), reason: 'New reason' });
        check('editing the reason without moving is allowed', sameSlot.status === 200 && sameSlot.data.reason === 'New reason', sameSlot);
        const offGridMove = await call('PUT', `/appointments/${mineId}`, mine.token, { appointmentDate: at(day1, '11:10'), reason: 'x' });
        check('moving to a time between slots is refused', offGridMove.status === 409, offGridMove);

        // Doctors and admins keep full control
        const docBooked = await call('POST', '/doctor/appointments', d1.token, { patientId: C.id, appointmentDate: at(day1, '11:00'), reason: 'Walk-in' });
        check('a doctor can still schedule any time', docBooked.status === 201, docBooked);
        check('their booking holds the slot', !free(await slots(A, d1, day1)).includes('11:00'));
        const crossDay = await call('PUT', `/appointments/${mineId}`, mine.token, { appointmentDate: at(dayPlus(3), '10:00'), reason: 'x' });
        check('moving to another day (a free slot) gives that day its own token', crossDay.status === 200, crossDay);

        // ---------- Alerts ----------
        await sleep(600);
        const textsTo = (to) => sent.filter((m) => m.To === to);
        const firstText = textsTo('+919876543210')[0];
        check('a booking sends a text to the patient (+91 added)', Boolean(firstText) && /token number is 001/.test(firstText.Body) && firstText.Body.startsWith('MedCare:'), sent.slice(0, 2));
        check('text is sent from the configured number', firstText?.From === '+15005550006');
        check('text uses the Twilio account and token', firstText?.auth === `Basic ${Buffer.from(`${SID}:${AUTH}`).toString('base64')}`);
        check('text goes to the right Twilio address', firstText?.url === `/2010-04-01/Accounts/${SID}/Messages.json`, firstText?.url);
        check('no WhatsApp unless the patient turns it on', !sent.some((m) => m.To.startsWith('whatsapp:')));
        check('a patient with no phone gets no text', sent.every((m) => !m.Body.includes('Patient Charlie')));

        const before = sent.length;
        const prefs = await call('PUT', '/users/profile', A.token, { alertSms: false, alertWhatsapp: true });
        check('patient chooses WhatsApp only', prefs.status === 200 && prefs.data.alertChannels.sms === false && prefs.data.alertChannels.whatsapp === true, prefs);
        await book(A, d1, at(dayPlus(4), '10:00'));
        await sleep(600);
        const fresh = sent.slice(before);
        check('then only WhatsApp is sent', fresh.length === 1 && fresh[0].To === 'whatsapp:+919876543210' && fresh[0].From === 'whatsapp:+14155238886', fresh);

        const both = await call('PUT', '/users/profile', A.token, { alertSms: 'true', alertWhatsapp: 'true' });
        const mark = sent.length;
        await book(A, d1, at(dayPlus(5), '10:00'));
        await sleep(600);
        check('with both on, both are sent', sent.slice(mark).map((m) => m.To).sort().join() === '+919876543210,whatsapp:+919876543210' && both.status === 200, sent.slice(mark));

        const off = await call('PUT', '/users/profile', A.token, { alertSms: false, alertWhatsapp: false });
        const mark2 = sent.length;
        const offBook = await book(A, d1, at(dayPlus(6), '10:00'));
        await sleep(600);
        check('with both off nothing is sent, the booking still works', off.status === 200 && offBook.status === 201 && sent.length === mark2);
        const inApp = (await call('GET', '/notifications', A.token)).list;
        check('the in-app notice is always created', inApp.some((n) => n.title.includes('Appointment confirmed')));

        // A provider refusing a number must not break booking
        refuse = '9123456789';
        const refusedBook = await book(B, d1, at(dayPlus(4), '11:00'));
        await sleep(600);
        check('a failing text provider never fails the booking', refusedBook.status === 201 && sent.some((m) => m.To === '+919123456789'), refusedBook);
        refuse = null;

        // ---------- Hindi ----------
        check('unknown language is refused', (await call('PUT', '/users/profile', D.token, { language: 'xx' })).status === 400);
        const hindi = await call('PUT', '/users/profile', D.token, { language: 'hi' });
        check('patient chooses Hindi', hindi.status === 200 && hindi.data.language === 'hi', hindi);
        const login = await call('POST', '/auth/login', null, { email: 'pat' + 'd@fixture.com', password });
        check('sign-in tells the app the language', login.language === 'hi', login);
        const hiBook = await book(D, d1, at(dayPlus(7), '10:00'));
        await sleep(600);
        const hiNotes = (await call('GET', '/notifications', D.token)).list;
        check('booking notice is in Hindi', hiNotes.some((n) => n.title.startsWith('अपॉइंटमेंट पक्की हुई') && n.message.includes('टोकन नंबर')), hiNotes.map((n) => n.title));
        const hiText = textsTo('+919000011111').at(-1);
        check('the text message is in Hindi too', Boolean(hiText) && hiText.Body.includes('अपॉइंटमेंट'), hiText);
        const hiAppt = hiBook.data._id;
        await call('PUT', `/appointments/${hiAppt}`, d1.token, { status: 'completed' });
        const hiStatus = (await call('GET', '/notifications', D.token)).list;
        check('status change notice is in Hindi', hiStatus.some((n) => n.title.startsWith('अपॉइंटमेंट: पूरी हुई')), hiStatus.map((n) => n.title));
        const enNotes = (await call('GET', '/notifications', B.token)).list;
        check('English stays the default', enNotes.some((n) => n.title.startsWith('Appointment confirmed')));

        // ---------- Public pages ----------
        await call('POST', '/auth/register', null, { name: 'Self Signed', email: 'selfdoc@fixture.com', password, role: 'doctor', specialization: 'Dentist' });
        const publicList = await fetch(`${base}/public/doctors`);
        const pub = await publicList.json();
        check('doctor list opens without signing in', publicList.status === 200 && pub.success === true);
        check('only approved doctors are listed', pub.data.map((d) => d.name).sort().join() === 'Asha Verma,Open Allday,Ravi Mehta', pub.data.map((d) => d.name));
        const verma = pub.data.find((d) => d.name === 'Asha Verma');
        check('list shows specialization, fee, experience, hours', verma.specialization === 'Cardiology' && verma.fee === 400 && verma.experience === 8 && verma.timings.length === 6 && verma.slotMinutes === 30 && verma.defaultTimings === false, verma);
        const mehta = pub.data.find((d) => d.name === 'Ravi Mehta');
        check('a doctor with no hours shows the default ones', mehta.defaultTimings === true && mehta.timings.length === 7);
        const leaked = JSON.stringify(pub);
        check('no emails, phones or passwords are exposed', !/fixture\.com|password|phone|email/i.test(leaked), leaked.slice(0, 200));

        // Today's queue with a doctor who is open all day
        const today = dayPlus(0);
        const nextSlot = new Date(Math.ceil((Date.now() + 120000) / 300000) * 300000).toISOString();
        if (new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(nextSlot)) !== today) throw new Error('Too close to midnight for the token checks');
        const t1 = await book(E, d3, nextSlot);
        const t2 = await book(F, d3, new Date(new Date(nextSlot).getTime() + 300000).toISOString());
        check('today: two tokens are booked', t1.status === 201 && t2.status === 201, [t1, t2]);
        const look = async (phone) => {
            const r = await fetch(`${base}/public/token-status`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) });
            return { status: r.status, ...(await r.json()) };
        };
        const found = await look('90000 22222');
        check('token lookup by phone, no sign-in', found.status === 200 && found.data.length === 1 && found.data[0].token === '001' && found.data[0].doctor === 'Open Allday', found);
        check('lookup shows waiting status, none ahead', ['waiting', 'approaching'].includes(found.data[0].status) && found.data[0].ahead === 0 && found.data[0].nowServing === null, found.data[0]);
        const second = await look('+91 90000-33333');
        check('another way of writing the number works', second.data?.[0]?.token === '002' && second.data[0].ahead === 1, second);
        check('lookup reveals no names or reasons', !/Echo|Foxtrot|Checkup|reason|name":"Patient/.test(JSON.stringify([found, second])), found);
        const nobody = await look('9999999999');
        check('unknown number: same empty answer', nobody.status === 200 && nobody.data.length === 0);
        check('too-short number is refused', (await look('12345')).status === 400);
        check('missing number is refused', (await look('')).status === 400);

        await call('POST', '/queue/call-next', d3.token);
        const calledLook = await look('9000022222');
        check('after the doctor calls: your turn, now serving 001', calledLook.data[0].status === 'your_turn' && calledLook.data[0].nowServing === '001', calledLook.data[0]);
        const waitLook = await look('9000033333');
        check('the next patient sees 001 is being served', waitLook.data[0].nowServing === '001' && waitLook.data[0].ahead === 1, waitLook.data[0]);
        const listed = (await (await fetch(`${base}/public/doctors`)).json()).data.find((d) => d.name === 'Open Allday');
        check('doctor list shows now serving and waiting', listed.nowServing === 1 && listed.waiting === 1, listed);

        let limited = 0;
        for (let i = 0; i < 20; i += 1) if ((await look('90000 22222')).status === 429) limited += 1;
        check('trying one number too often is slowed down', limited >= 1, limited);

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
