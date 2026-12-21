// Checks for: medicine refill (request + day-before notice) and the doctor's pre-visit summary.
const { spawn, execFileSync } = require('child_process');
const dir = require('path').join(__dirname, '..');
const mongoose = require(dir + '/node_modules/mongoose');
const PORT = 5019, base = `http://localhost:${PORT}/api`, MONGO = `${(process.env.MONGO_TEST_URI || 'mongodb://localhost:27017').replace(/\/+$/, '')}/pms_daily_test`;
const password = `Fixture-${Math.random().toString(36).slice(2, 10)}-9A`;
const env = { ...process.env, MONGO_URI: MONGO, PORT: String(PORT), NODE_ENV: 'development', JWT_SECRET: 'daily-test-secret', BREVO_API_KEY: '', CLINIC_TIMEZONE: 'Asia/Kolkata' };
let passed = 0; const failed = [];
const check = (name, ok, extra) => { if (ok) passed += 1; else failed.push(name + (extra !== undefined ? ` → ${JSON.stringify(extra)}` : '')); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && extra !== undefined ? ' → ' + JSON.stringify(extra) : ''}`); };
const call = async (method, url, token, body, extra = {}) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const oid = (v) => new mongoose.Types.ObjectId(v);

(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.db.dropDatabase();
  const server = spawn('node', ['server.js'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 60; i += 1) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await sleep(250); } }
    execFileSync('node', ['scripts/createAdmin.js', '--email', 'admin@fixture.com', '--name', 'Test Admin'], { cwd: dir, env: { ...env, ADMIN_PASSWORD: password }, stdio: 'pipe' });
    const admin = (await call('POST', '/auth/login', null, { email: 'admin@fixture.com', password })).token;
    const doctor = async (n, name) => {
      const made = await call('POST', '/admin/doctors', admin, { name, email: `doc${n}@fixture.com`, password, specialization: 'General', experience: 5, consultationFee: 100, qualifications: 'MBBS' });
      const token = (await call('POST', '/auth/login', null, { email: `doc${n}@fixture.com`, password })).token;
      const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      await call('PUT', '/users/profile', token, { slotMinutes: 5, availableSlots: days.map((day) => ({ day, startTime: '00:00', endTime: '23:55' })) });
      return { id: made.data._id, token };
    };
    const patient = async (n, name) => { const r = await call('POST', '/auth/register', null, { name, email: `pat${n}@fixture.com`, password, role: 'patient', gender: 'Female', age: 40 }); return { id: r._id, token: r.token, name }; };
    const d1 = await doctor(1, 'Asha Verma'), d2 = await doctor(2, 'Ravi Mehta');
    const A = await patient('a', 'Patient Alpha'), B = await patient('b', 'Patient Bravo');
    const notes = async (token) => (await (await fetch(base + '/notifications', { headers: { Authorization: `Bearer ${token}` } })).json());

    console.log('\n-- refill request');
    const mk = (doc, p, medicines) => call('POST', '/prescriptions', doc.token, { patientId: p.id, medicines });
    const ending = await mk(d1, A, [{ name: 'Paracetamol', dosage: '500mg', frequency: '1-0-1', duration: '2 days' }, { name: 'Vitamin C', dosage: '1 tab', frequency: 'once daily', duration: '60 days' }]);
    const longOnly = await mk(d1, A, [{ name: 'Calcium', dosage: '1 tab', frequency: 'once daily', duration: '60 days' }]);
    check('prescriptions created', ending.success && longOnly.success, [ending.message, longOnly.message]);
    const eid = ending.data._id, lid = longOnly.data._id;
    check('visitor refused', (await call('POST', `/prescriptions/${eid}/refill`, null)).status === 401);
    check('doctor refused (patient only)', (await call('POST', `/prescriptions/${eid}/refill`, d1.token)).status === 403);
    check('someone else cannot ask for it', (await call('POST', `/prescriptions/${eid}/refill`, B.token)).status === 404);
    check('bad id is 404', (await call('POST', '/prescriptions/not-an-id/refill', A.token)).status === 404);
    check('nothing ending soon → 400', (await call('POST', `/prescriptions/${lid}/refill`, A.token)).status === 400);
    const ask = await call('POST', `/prescriptions/${eid}/refill`, A.token);
    check('refill asked', ask.status === 200 && ask.data?.asked === true, ask);
    const dn = await notes(d1.token);
    const note = dn.find((n) => n.title === 'Refill request');
    check('doctor was told', Boolean(note), dn.map((n) => n.title));
    check('names only the ending medicine', note && note.message.includes('Paracetamol') && !note.message.includes('Vitamin C') && note.message.includes('Patient Alpha'), note?.message);
    check('other doctor not told', !(await notes(d2.token)).some((n) => n.title === 'Refill request'));
    check('second ask refused (429)', (await call('POST', `/prescriptions/${eid}/refill`, A.token)).status === 429);
    check('still only one notice', (await notes(d1.token)).filter((n) => n.title === 'Refill request').length === 1);
    const quick = await Promise.all([1, 2, 3].map(() => call('POST', `/prescriptions/${lid}/refill`, A.token)));
    check('refill flag never shown to the patient', !JSON.stringify((await call('GET', '/prescriptions', A.token)).data).includes('refillAskedAt'));
    // after a day the patient may ask again
    await mongoose.connection.db.collection('prescriptions').updateOne({ _id: oid(eid) }, { $set: { refillAskedAt: new Date(Date.now() - 25 * 3600000) } });
    check('can ask again after a day', (await call('POST', `/prescriptions/${eid}/refill`, A.token)).status === 200);
    // two taps at once on a fresh prescription → only one notice
    const fresh = await mk(d2, B, [{ name: 'Cetirizine', dosage: '10mg', frequency: 'night', duration: '1 day' }]);
    const both = await Promise.all([1, 2].map(() => call('POST', `/prescriptions/${fresh.data._id}/refill`, B.token)));
    check('two taps at once → one ok, one 429', both.filter((r) => r.status === 200).length === 1 && both.filter((r) => r.status === 429).length === 1, both.map((r) => r.status));
    check('…and the doctor got one notice', (await notes(d2.token)).filter((n) => n.title === 'Refill request').length === 1);

    console.log('\n-- the day-before notice');
    const { tick } = require(dir + '/utils/reminders');
    const { clinicInstant } = require(dir + '/utils/slots');
    const { today } = require(dir + '/utils/clinicTime');
    const day = today();
    const made = await mongoose.connection.db.collection('prescriptions').insertOne({ patient: oid(A.id), doctor: oid(d1.id), medicines: [{ name: 'Azithromycin', dosage: '250mg', frequency: '1-0-1', duration: '2 days' }], reminders: true, date: clinicInstant(day, '00:30') });
    await tick(clinicInstant(day, '09:30').getTime());
    let an = await notes(A.token);
    const ends = an.filter((n) => n.title === 'Medicine ending soon');
    check('patient told the day before the last day', ends.length >= 1 && ends[0].message.includes('Azithromycin'), an.map((n) => n.title));
    const count1 = ends.length;
    await tick(clinicInstant(day, '09:45').getTime());
    check('not told twice', (await notes(A.token)).filter((n) => n.title === 'Medicine ending soon').length === count1);
    await mongoose.connection.db.collection('prescriptions').updateOne({ _id: made.insertedId }, { $set: { reminders: false } });
    const before = (await notes(A.token)).length;
    await tick(clinicInstant(day, '09:50').getTime());
    check('reminders off → silent', (await notes(A.token)).length === before);

    console.log('\n-- doctor pre-visit summary');
    const slot = (doc, ms) => new Date(Math.ceil(ms / 300000) * 300000).toISOString();
    const bookA = await call('POST', '/appointments', A.token, { doctorId: d1.id, appointmentDate: slot(d1, Date.now() + 2 * 86400000), reason: 'Chest pain and dizziness' });
    const aid = bookA.data?._id;
    check('appointment booked', Boolean(aid), bookA.message);
    await call('POST', '/vitals', A.token, { systolic: 150, diastolic: 95, heartRate: 88, glucose: 210, glucoseTiming: 'fasting' });
    await call('POST', '/vitals', A.token, { systolic: 140, diastolic: 90 });
    await mongoose.connection.db.collection('users').updateOne({ _id: oid(A.id) }, { $set: { allergies: 'Penicillin', medicalConditions: 'Diabetes' } });
    const s = await call('GET', `/queue/appointments/${aid}/summary`, d1.token);
    check('own doctor can read', s.status === 200 && s.success, s.message);
    const d = s.data || {};
    check('reason, allergies and conditions', d.reason === 'Chest pain and dizziness' && d.patient?.allergies === 'Penicillin' && d.patient?.conditions === 'Diabetes' && d.patient?.name === 'Patient Alpha', d.patient);
    check('7-day readings and summary', d.days === 7 && d.vitals?.summary?.count === 2 && d.vitals.summary.bloodPressure.latest.systolic > 0 && d.vitals.summary.glucose.latest.value === 210, d.vitals?.summary);
    check('latest readings listed', Array.isArray(d.vitals?.latest) && d.vitals.latest.length === 2);
    check('medicines from recent prescriptions', d.medicines?.some((m) => m.name === 'Paracetamol'), d.medicines);
    check('no email / password / phone leaked', !/password|email|phone|@fixture/i.test(JSON.stringify(s.data)), Object.keys(d.patient || {}));
    check('other doctor refused (404)', (await call('GET', `/queue/appointments/${aid}/summary`, d2.token)).status === 404);
    check('patient refused (403)', (await call('GET', `/queue/appointments/${aid}/summary`, A.token)).status === 403);
    check('another patient refused (403)', (await call('GET', `/queue/appointments/${aid}/summary`, B.token)).status === 403);
    check('admin refused (403)', (await call('GET', `/queue/appointments/${aid}/summary`, admin)).status === 403);
    check('visitor refused (401)', (await call('GET', `/queue/appointments/${aid}/summary`, null)).status === 401);
    check('bad id → 404', (await call('GET', '/queue/appointments/xyz/summary', d1.token)).status === 404);
    check('made-up id → 404', (await call('GET', '/queue/appointments/000000000000000000000000/summary', d1.token)).status === 404);
    // old visit
    await mongoose.connection.db.collection('appointments').updateOne({ _id: oid(aid) }, { $set: { appointmentDate: new Date(Date.now() - 10 * 86400000) } });
    check('visit older than a week → 403', (await call('GET', `/queue/appointments/${aid}/summary`, d1.token)).status === 403);
    await mongoose.connection.db.collection('appointments').updateOne({ _id: oid(aid) }, { $set: { appointmentDate: new Date(Date.now() + 86400000), status: 'cancelled' } });
    check('cancelled visit → 404', (await call('GET', `/queue/appointments/${aid}/summary`, d1.token)).status === 404);
    // readings older than a week are not shown
    const bookB = await call('POST', '/appointments', B.token, { doctorId: d1.id, appointmentDate: slot(d1, Date.now() + 3 * 86400000), reason: 'Cold' });
    await mongoose.connection.db.collection('vitals').insertOne({ patient: oid(B.id), systolic: 120, diastolic: 80, takenAt: new Date(Date.now() - 9 * 86400000), createdAt: new Date() });
    const sb = await call('GET', `/queue/appointments/${bookB.data._id}/summary`, d1.token);
    check('readings older than 7 days not shown', sb.status === 200 && sb.data.vitals.summary.count === 0 && sb.data.vitals.latest.length === 0, sb.data?.vitals);
    check('no allergies → empty text', sb.data?.patient?.allergies === '' && sb.data?.patient?.conditions === '');
    check('response not cached', (await fetch(`${base}/queue/appointments/${bookB.data._id}/summary`, { headers: { Authorization: `Bearer ${d1.token}` } })).headers.get('cache-control') !== 'public');
    check('no server errors in log', !/Error|Unhandled/i.test(log.replace(/Reminder check failed/g, '')), log.split('\n').filter((l) => /error/i.test(l)).slice(0, 3));
  } finally {
    server.kill();
    await mongoose.connection.db.dropDatabase().catch(() => {});
    await mongoose.disconnect();
  }
  console.log(`\n${passed} passed, ${failed.length} failed`);
  failed.forEach((f) => console.log('  FAIL', f));
  process.exit(failed.length ? 1 : 0);
})();
