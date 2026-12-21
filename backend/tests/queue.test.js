// End-to-end checks of the token queue against a throwaway database.
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const dir = require('path').join(__dirname, '..');
const mongoose = require(dir + '/node_modules/mongoose');

const PORT = 5013;
const base = `http://localhost:${PORT}/api`;
const MONGO = `${(process.env.MONGO_TEST_URI || 'mongodb://localhost:27017').replace(/\/+$/, '')}/pms_queue_test`;
const password = `Fixture-${Math.random().toString(36).slice(2, 10)}-9A`;
const env = { ...process.env, MONGO_URI: MONGO, PORT: String(PORT), NODE_ENV: 'development', JWT_SECRET: 'queue-test-secret', QUEUE_TICK_MS: '400', BREVO_API_KEY: '', CLINIC_TIMEZONE: 'Asia/Kolkata' };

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
const inMinutes = (m) => new Date(Date.now() + m * 60000).toISOString();
const inDays = (d) => new Date(Date.now() + d * 86400000).toISOString();
const dayIn = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(iso));

// Collects the live events one signed-in user receives
const listen = async (token) => {
    const events = [];
    const control = new AbortController();
    const res = await fetch(`${base}/queue/stream`, { headers: { Authorization: `Bearer ${token}` }, signal: control.signal });
    const reader = res.body.getReader();
    (async () => {
        const decoder = new TextDecoder();
        try {
            for (;;) {
                const { value, done } = await reader.read();
                if (done) break;
                for (const line of decoder.decode(value).split('\n')) if (line.startsWith('event: ')) events.push(line.slice(7));
            }
        } catch { /* closed */ }
    })();
    return { status: res.status, events, close: () => control.abort(), clear: () => { events.length = 0; } };
};

(async () => {
    await mongoose.connect(MONGO);
    await mongoose.connection.db.dropDatabase();
    const server = spawn('node', ['server.js'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    server.stdout.on('data', (d) => { log += d; });
    server.stderr.on('data', (d) => { log += d; });
    const streams = [];
    try {
        for (let i = 0; i < 60; i += 1) {
            try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); }
        }
        execFileSync('node', ['scripts/createAdmin.js', '--email', 'admin@fixture.com', '--name', 'Test Admin'], { cwd: dir, env: { ...env, ADMIN_PASSWORD: password }, stdio: 'pipe' });
        const admin = (await call('POST', '/auth/login', null, { email: 'admin@fixture.com', password })).token;
        check('admin signs in', Boolean(admin));

        const doctor = async (n, name) => {
            const made = await call('POST', '/admin/doctors', admin, { name, email: `doc${n}@fixture.com`, password, specialization: 'General', experience: 5, consultationFee: 100, qualifications: 'MBBS' });
            const token = (await call('POST', '/auth/login', null, { email: `doc${n}@fixture.com`, password })).token;
            // Open all day with 5-minute visits, so tests can book at any time
            const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
            await call('PUT', '/users/profile', token, { slotMinutes: 5, availableSlots: days.map((day) => ({ day, startTime: '00:00', endTime: '23:55' })) });
            return { id: made.data._id, token };
        };
        const patient = async (n, name) => {
            const r = await call('POST', '/auth/register', null, { name, email: `pat${n}@fixture.com`, password, role: 'patient', gender: 'Female' });
            return { id: r._id, token: r.token, name };
        };
        const d1 = await doctor(1, 'Asha Verma');
        const d2 = await doctor(2, 'Ravi Mehta');
        const A = await patient('a', 'Patient Alpha');
        const B = await patient('b', 'Patient Bravo');
        const C = await patient('c', 'Patient Charlie');

        // Patients now book time slots: each booking takes the next free 5-minute slot at or after the time asked for
        const used = new Map();
        const grid = (doc, iso) => {
            const first = new Date(iso).getTime();
            if (Number.isNaN(first)) return iso;
            let ms = Math.ceil(first / 300000) * 300000;
            const key = `${doc.id}|${dayIn(ms)}`;
            const set = used.get(key) || new Set();
            used.set(key, set);
            while (set.has(ms)) ms += 300000;
            set.add(ms);
            return new Date(ms).toISOString();
        };
        const book = (p, doc, when) => call('POST', '/appointments', p.token, { doctorId: doc.id, appointmentDate: grid(doc, when), reason: 'Checkup' });
        const mine = async (p) => (await call('GET', '/queue/mine', p.token)).data.visits;
        const visit = async (p, id) => (await mine(p)).find((v) => v.id === id);
        const notes = async (p) => (await call('GET', '/notifications', p.token)).list;
        const countNotes = async (p, part) => (await notes(p)).filter((n) => n.title.includes(part) || n.message.includes(part)).length;

        const adminLive = await listen(admin);
        const docLive = await listen(d1.token);
        const aLive = await listen(A.token);
        streams.push(adminLive, docLive, aLive);
        check('live stream opens for a signed-in user', adminLive.status === 200 && aLive.status === 200);
        check('live stream refuses visitors', (await fetch(`${base}/queue/stream`)).status === 401);

        // 1-3: booking order gives 001, 002, 003
        const when = inMinutes(60);
        const day = dayIn(when);
        if (day !== dayIn(new Date())) throw new Error('Too close to midnight for same-day checks');
        const a = await book(A, d1, when);
        const b = await book(B, d1, when);
        const c = await book(C, d1, when);
        check('1. first patient gets token 001', a.status === 201 && a.ticket?.token === 1, a);
        check('2. second patient gets token 002', b.ticket?.token === 2, b);
        check('3. third patient gets token 003', c.ticket?.token === 3, c);
        check('ticket carries doctor and time', a.ticket.doctorName === 'Asha Verma' && a.ticket.appointmentDate === a.data.appointmentDate);
        const ids = { a: a.data._id, b: b.data._id, c: c.data._id };

        const seen = [await visit(A, ids.a), await visit(B, ids.b), await visit(C, ids.c)];
        check('4. each patient sees own token, doctor and time', seen.every((v, i) => v && v.token === i + 1 && v.doctor.name === 'Asha Verma' && v.appointmentDate === [a, b, c][i].data.appointmentDate), seen);
        check('4. patients ahead are right', seen.map((v) => v.ahead).join() === '0,1,2', seen.map((v) => v.ahead));
        const booking = (await notes(A)).find((n) => n.title.includes('Appointment confirmed'));
        check('booking notification has name, doctor and token', booking && ['Patient Alpha', 'Asha Verma', '001'].every((x) => booking.message.includes(x)), booking);
        check('no alert an hour ahead', (await countNotes(A, 'approximately 15 minutes')) === 0);

        await sleep(200);
        check('admin screen is told about bookings', adminLive.events.includes('queue'));
        check('doctor screen is told about bookings', docLive.events.includes('queue'));
        adminLive.clear(); aLive.clear();

        // 5-6: call 001
        const first = await call('POST', '/queue/call-next', d1.token);
        check('5. doctor calls token 001', first.status === 200 && first.data.token === 1, first);
        check('6. patient A is told it is their turn', (await countNotes(A, 'now active')) === 1);
        check('status becomes Your Turn', (await visit(A, ids.a)).status === 'your_turn');
        check('others see the number being served', (await visit(B, ids.b)).nowServing === 1);
        check('B is alerted about 15 minutes ahead', (await countNotes(B, 'approximately 15 minutes')) === 1);
        check('B status is approaching', (await visit(B, ids.b)).status === 'approaching');
        check('C is not alerted yet', (await countNotes(C, 'approximately 15 minutes')) === 0);
        await sleep(300);
        check('live: admin and patient are told about the call', adminLive.events.includes('queue') && aLive.events.includes('queue') && aLive.events.includes('notification'), aLive.events);

        const again = await call('POST', '/queue/call-next', d1.token);
        check('cannot call another while one is current', again.status === 409, again);
        const started = await call('POST', `/queue/appointments/${ids.a}/start`, d1.token);
        check('doctor starts the consultation', started.status === 200 && (await visit(A, ids.a)).status === 'in_progress', started);
        await sleep(1300);
        check('nothing is completed automatically', (await visit(A, ids.a)).status === 'in_progress');

        // 7-9
        adminLive.clear();
        const done = await call('POST', `/queue/appointments/${ids.a}/complete`, d1.token);
        check('7. doctor completes A', done.status === 200 && (await visit(A, ids.a)).status === 'completed', done);
        const board = (await call('GET', '/queue/doctor', d1.token)).data;
        check('8. 002 is the next token', board.next?.token === 2 && board.current === null && board.waiting === 2, board.next);
        await sleep(300);
        check('9. admin is told in real time', adminLive.events.includes('queue'));
        const overview = (await call('GET', '/queue/admin', admin)).data;
        check('9. admin sees the changes', overview.stats.completed === 1 && overview.stats.waiting === 2 && overview.queues[0].next.token === 2, overview.stats);

        // 10: once only, even across many checks and changes
        await sleep(1500);
        await call('POST', '/queue/pause', admin, { doctorId: d1.id, paused: true });
        await call('POST', '/queue/pause', admin, { doctorId: d1.id, paused: false });
        await sleep(900);
        check('10. B got the 15-minute alert only once', (await countNotes(B, 'approximately 15 minutes')) === 1);
        check('10. C got the 15-minute alert only once', (await countNotes(C, 'approximately 15 minutes')) === 1);

        // Alert from the timer alone (no one touching the queue)
        const T = await patient('t', 'Patient Timer');
        const later = await book(T, d2, inMinutes(45));
        check('doctor queues are separate (Ravi starts at 001)', later.ticket.token === 1, later);
        check('no early alert for the later visit', (await countNotes(T, 'approximately 15 minutes')) === 0);
        await mongoose.connection.db.collection('appointments').updateOne({ _id: new mongoose.Types.ObjectId(later.data._id) }, { $set: { appointmentDate: new Date(Date.now() + 12 * 60000) } });
        await sleep(1600);
        check('timer sends the 15-minute alert once', (await countNotes(T, 'approximately 15 minutes')) === 1, await countNotes(T, 'approximately 15 minutes'));

        // 11: simultaneous bookings
        const crowd = [];
        for (let i = 0; i < 25; i += 1) crowd.push(await patient(`n${i}`, `Crowd ${i}`));
        const future = inDays(3);
        const rush = await Promise.all(crowd.map((p) => book(p, d2, future)));
        const numbers = rush.map((r) => r.ticket?.token).sort((x, y) => x - y);
        check('11. 25 simultaneous bookings get 001-025 with no duplicates', numbers.join() === Array.from({ length: 25 }, (_, i) => i + 1).join(), numbers);

        // 12: privacy and permissions
        const bMine = await mine(B);
        check('12. B sees only B\'s visit', bMine.length === 1 && bMine[0].id === ids.b);
        check('12. no other patient data in B\'s view', !JSON.stringify(bMine).includes('Alpha') && !JSON.stringify(bMine).includes('Charlie'));
        const listB = (await call('GET', '/appointments', B.token)).data;
        check('12. appointment list is own only', listB.length === 1);
        check('12. B cannot open admin queue', (await call('GET', '/queue/admin', B.token)).status === 403);
        check('12. B cannot open doctor queue', (await call('GET', '/queue/doctor', B.token)).status === 403);
        check('12. B cannot read the activity log', (await call('GET', '/queue/admin/log', B.token)).status === 403);
        check('12. B cannot change C\'s appointment', (await call('PUT', `/appointments/${ids.c}`, B.token, { status: 'cancelled' })).status === 401);
        for (const action of ['start', 'complete', 'absent', 'skip', 'recall', 'cancel']) {
            check(`patient cannot ${action}`, (await call('POST', `/queue/appointments/${ids.b}/${action}`, B.token)).status === 403);
        }
        check('patient cannot call next', (await call('POST', '/queue/call-next', B.token)).status === 403);
        check('patient cannot pause', (await call('POST', '/queue/pause', B.token, { doctorId: d1.id, paused: true })).status === 403);
        check('patient cannot edit through admin route', (await call('PUT', `/queue/appointments/${ids.b}`, B.token, { tokenNumber: 1 })).status === 403);
        check('patient cannot set own token', (await call('PUT', `/appointments/${ids.b}`, B.token, { token: { number: 1 } })).status === 400);
        await call('PUT', `/appointments/${ids.b}`, admin, { 'token.number': 99, token: { number: 99 } });
        check('token cannot be written through the old update route', (await visit(B, ids.b)).token === 2);
        check('other doctor cannot act on this queue', (await call('POST', `/queue/appointments/${ids.b}/complete`, d2.token)).status === 404);
        check('doctor cannot skip', (await call('POST', `/queue/appointments/${ids.b}/skip`, d1.token)).status === 403);
        check('past day cannot be booked', (await book(A, d1, inDays(-2))).status === 400);
        check('bad date is refused', (await book(A, d1, 'nonsense')).status === 400);

        // Cancellation does not block the queue
        const X = await patient('x', 'Patient Xray');
        const Y = await patient('y', 'Patient Yankee');
        const x = (await book(X, d1, when)).data;
        const y = (await book(Y, d1, when)).data;
        await call('PUT', `/appointments/${ids.b}`, B.token, { status: 'cancelled' });
        const afterCancel = await call('POST', '/queue/call-next', d1.token);
        check('cancelled token is passed over (003 is called)', afterCancel.data?.token === 3, afterCancel);
        check('cancelled patient shows Cancelled', (await visit(B, ids.b)).status === 'cancelled');
        const fresh = await book(B, d1, when);
        check('numbers are never reused', fresh.ticket.token === 6, fresh.ticket);

        // No-show, recall, skip
        const absent = await call('POST', `/queue/appointments/${ids.c}/absent`, d1.token);
        check('doctor marks absent', absent.status === 200 && (await visit(C, ids.c)).status === 'no_show', absent);
        const skip = await call('POST', `/queue/appointments/${x._id}/skip`, admin);
        check('admin skips 004', skip.status === 200, skip);
        const next = await call('POST', '/queue/call-next', admin, { doctorId: d1.id });
        check('after skipping, 005 is called', next.data?.token === 5, next);
        const recallBusy = await call('POST', `/queue/appointments/${ids.c}/recall`, admin);
        check('recall while busy puts the patient next', recallBusy.status === 200 && (await call('GET', '/queue/doctor', d1.token)).data.next.token === 3, recallBusy);
        await call('POST', `/queue/appointments/${y._id}/complete`, d1.token);
        const recalled = await call('POST', '/queue/call-next', d1.token);
        check('recalled patient is called next', recalled.data?.token === 3, recalled);
        check('they get the turn alert again', (await countNotes(C, 'now active')) === 2);
        await call('POST', `/queue/appointments/${ids.c}/complete`, d1.token);

        // Pause and resume
        await call('POST', '/queue/pause', admin, { doctorId: d1.id, paused: true });
        const paused = await call('POST', '/queue/call-next', d1.token);
        check('paused queue refuses call next', paused.status === 409 && /paused/i.test(paused.message), paused);
        check('patient is shown the pause', (await visit(X, x._id)).paused === true);
        await call('POST', '/queue/pause', admin, { doctorId: d1.id, paused: false });

        // Manual token management
        const dup = await call('PUT', `/queue/appointments/${x._id}`, admin, { tokenNumber: 6 });
        check('a used token number is refused', dup.status === 409, dup);
        const manual = await call('PUT', `/queue/appointments/${x._id}`, admin, { tokenNumber: 20 });
        check('admin sets token 020', manual.data?.token === 20 && (await visit(X, x._id)).token === 20, manual);
        const generated = await call('PUT', `/queue/appointments/${x._id}`, admin, { newToken: true });
        check('admin generates a new token (021)', generated.data?.token === 21, generated);
        check('nothing to change is refused', (await call('PUT', `/queue/appointments/${x._id}`, admin, {})).status === 400);

        // Rescheduling and changing doctor
        const moved = await call('PUT', `/appointments/${x._id}`, X.token, { appointmentDate: grid(d1, inDays(5)), reason: 'Checkup' });
        const movedVisit = await visit(X, x._id);
        check('reschedule gives the first token of the new day', moved.status === 200 && movedVisit.token === 1 && movedVisit.day === dayIn(inDays(5)) && movedVisit.status === 'confirmed', movedVisit);
        check('patient is told about the new token', (await countNotes(X, 'Appointment updated')) === 1, (await notes(X)).map((n) => n.title));
        const switched = await call('PUT', `/queue/appointments/${x._id}`, admin, { doctorId: d2.id });
        const switchedVisit = await visit(X, x._id);
        check('changing doctor moves to that doctor\'s queue', switched.status === 200 && switchedVisit.doctor.name === 'Ravi Mehta' && switchedVisit.token === 1, switchedVisit);
        const retimed = await call('PUT', `/queue/appointments/${x._id}`, admin, { appointmentDate: future });
        check('admin changes date: next number in that queue', retimed.data?.token === 26, retimed);
        const cancelled = await call('POST', `/queue/appointments/${x._id}/cancel`, admin);
        check('admin cancels', cancelled.status === 200 && (await visit(X, x._id)).status === 'cancelled', cancelled);

        // Existing endpoints keep working
        const z = (await book(A, d1, inDays(1))).data;
        check('doctor\'s old status update still works', (await call('PUT', `/doctor/appointments/${z._id}`, d1.token, { status: 'scheduled' })).status === 200);
        check('admin\'s old status update still works', (await call('PUT', `/appointments/${z._id}`, admin, { status: 'completed' })).status === 200);
        check('patient cannot cancel a finished visit', (await call('PUT', `/appointments/${z._id}`, A.token, { status: 'cancelled' })).status === 400);
        check('admin delete still works', (await call('DELETE', `/appointments/${z._id}`, admin)).status === 200);

        // Search and filters
        const search = async (query) => (await call('GET', `/queue/admin?${query}`, admin)).data.items;
        check('search by name', (await search('q=yankee')).length === 1);
        check('search by token number', (await search(`q=001&doctor=${d1.id}`)).every((i) => i.token === 1));
        check('search by full appointment ID (any date)', (await search(`q=${x._id}`)).length === 1);
        check('search by short ID', (await search(`q=${ids.a.slice(-6)}`)).some((i) => i.id === ids.a));
        check('filter by status', (await search('status=completed')).every((i) => i.state === 'completed'));
        check('filter by date', (await search(`date=${dayIn(future)}`)).length === 26);
        check('upcoming view', (await search('date=upcoming')).every((i) => i.day > day));
        check('filter by doctor', (await search(`doctor=${d2.id}`)).every((i) => i.doctor.name === 'Ravi Mehta'));

        const entries = (await call('GET', '/queue/admin/log', admin)).data;
        const actions = new Set(entries.map((e) => e.action));
        check('manual changes are logged', ['called', 'skipped', 'edited', 'queue paused', 'queue resumed', 'cancelled', 'deleted', 'completed', 'marked absent'].every((x2) => actions.has(x2)), [...actions]);
        check('log names who did it', entries.every((e) => e.actorName && e.actorRole));

        // Older appointments without a token get one
        const old = await mongoose.connection.db.collection('appointments').insertOne({ patient: new mongoose.Types.ObjectId(A.id), doctor: new mongoose.Types.ObjectId(d1.id), appointmentDate: new Date(Date.now() + 8 * 86400000), reason: 'Old booking', status: 'pending', createdAt: new Date() });
        await sleep(1300);
        check('older upcoming booking receives a token', (await visit(A, String(old.insertedId)))?.token === 1);

        // Doctor books for one of their own patients
        const docBook = (token, patientId, when2 = inDays(4)) => call('POST', '/doctor/appointments', token, { patientId, appointmentDate: when2, reason: 'Follow up' });
        const byDoctor = await docBook(d1.token, A.id);
        check('doctor books for own patient, with a token', byDoctor.status === 201 && byDoctor.data.token.number === 1 && byDoctor.data.status === 'scheduled' && byDoctor.data.doctor === d1.id, byDoctor);
        check('patient sees the doctor-made booking', (await visit(A, byDoctor.data._id))?.token === 1);
        check('patient is told about it', (await notes(A)).some((n) => n.title.includes('Appointment confirmed') && n.message.includes('Follow up') === false));
        const stranger = await patient('s', 'Patient Stranger');
        check('doctor cannot book a stranger', (await docBook(d1.token, stranger.id)).status === 404);
        check('doctor cannot book another doctor as patient', (await docBook(d1.token, d2.id)).status === 404);
        check('bad patient id is refused', (await docBook(d1.token, 'nonsense')).status === 404);
        check('doctor booking refuses a past day', (await docBook(d1.token, A.id, inDays(-3))).status === 400);
        check('patient cannot use the doctor booking route', (await docBook(A.token, A.id)).status === 403);
        check('admin cannot use the doctor booking route', (await docBook(admin, A.id)).status === 403);
        check('doctor still cannot use the patient booking route', (await call('POST', '/appointments', d1.token, { doctorId: d1.id, appointmentDate: inDays(4), reason: 'x' })).status === 403);
        const before = (await call('GET', '/doctor/stats', d1.token)).data.pendingAppointments;
        await book(B, d1, inDays(6));
        check('a new booking counts as pending for the doctor', (await call('GET', '/doctor/stats', d1.token)).data.pendingAppointments === before + 1);

        check('server logged no errors',!/Error|failed/i.test(log), log.slice(-800));
    } catch (error) {
        failed.push(error.message);
        console.error(error);
        console.log(log.slice(-1500));
    } finally {
        streams.forEach((s) => s.close());
        server.kill();
        await mongoose.connection.db.dropDatabase();
        await mongoose.disconnect();
        console.log(`\n${passed} passed, ${failed.length} failed`);
        failed.forEach((f) => console.log('  - ' + f));
    }
})();
