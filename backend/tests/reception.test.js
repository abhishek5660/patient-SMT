// Receptionist accounts: created only by an admin, run the queue and walk-ins, and see nothing medical.
const { createSuite, sleep } = require('./helpers');
const { today } = require('../utils/clinicTime');

const suite = createSuite({ name: 'reception', port: 5035 });
const { call, check, password, base } = suite;

suite.run(async ({ adminToken }) => {
    const strong = `${password}-desk1`;
    const doctor = (await call('POST', '/admin/doctors', adminToken, { name: 'Asha Verma', email: 'doc1@fixture.com', password, specialization: 'General', experience: 5, consultationFee: 100, qualifications: 'MBBS' })).data;
    const docToken = (await call('POST', '/auth/login', null, { email: 'doc1@fixture.com', password })).token;
    const patient = await call('POST', '/auth/register', null, { name: 'Patient Alpha', email: 'pat1@fixture.com', password, phone: '9876543210', age: 30, gender: 'Male' });

    // ---- only an admin creates reception accounts
    const create = (token, body) => call('POST', '/admin/receptionists', token, body);
    const good = { name: 'Front Desk', email: 'desk@fixture.com', phone: '9876500000', password: strong };
    check('there is no public sign-up for receptionists', (await call('POST', '/auth/register', null, { name: 'X', email: 'x@fixture.com', password: strong, role: 'receptionist' })).status === 403);
    check('visitor cannot create one', (await create(null, good)).status === 401);
    check('patient cannot create one', (await create(patient.token, good)).status === 403);
    check('doctor cannot create one', (await create(docToken, good)).status === 403);
    check('weak password refused', (await create(adminToken, { ...good, password: 'abc123' })).status === 400);
    check('password without a number refused', (await create(adminToken, { ...good, password: 'onlyletters' })).status === 400);
    check('bad email refused', (await create(adminToken, { ...good, email: 'not-an-email' })).status === 400);
    check('name is required', (await create(adminToken, { ...good, name: ' ' })).status === 400);
    const made = await create(adminToken, good);
    check('admin creates a receptionist', made.status === 201 && made.data?.email === 'desk@fixture.com', made);
    check('the password is never returned', !JSON.stringify(made).includes(strong) && !JSON.stringify(made).includes('password'));
    check('the same email cannot be used again', (await create(adminToken, good)).status === 409);
    check('an existing patient email is also refused', (await create(adminToken, { ...good, email: 'pat1@fixture.com' })).status === 409);
    const listed = await call('GET', '/admin/receptionists', adminToken);
    check('admin lists receptionists without passwords', listed.data.length === 1 && !JSON.stringify(listed).includes('password'), listed);
    check('only admin can list them', (await call('GET', '/admin/receptionists', docToken)).status === 403);

    // ---- sign in
    const login = await call('POST', '/auth/login', null, { email: 'desk@fixture.com', password: strong });
    check('receptionist signs in with role receptionist', login.role === 'receptionist' && Boolean(login.token), login);
    const R = login.token;
    check('wrong password refused', (await call('POST', '/auth/login', null, { email: 'desk@fixture.com', password: 'wrong-pass-1' })).status === 401);
    check('profile loads', (await call('GET', '/auth/profile', R)).role === 'receptionist');

    // ---- what the front desk can do
    const walk = await call('POST', '/reception/walk-in', R, { name: 'Ramu Ram', phone: '9876500011', age: 55, gender: 'Male', doctorId: doctor._id });
    check('receptionist gives a walk-in token', walk.status === 201 && /^\d{3}$/.test(walk.data?.token), walk);
    const queueNow = await call('GET', '/queue/admin', R);
    const row = queueNow.data?.items?.find((i) => i.patient?.name === 'Ramu Ram');
    check('receptionist sees the queue', queueNow.status === 200 && Boolean(row), queueNow.status);
    check('the queue lists doctors for the walk-in form', queueNow.data?.doctors?.some((d) => String(d.id) === String(doctor._id)));
    check('activity log is open to reception', (await call('GET', '/queue/admin/log', R)).status === 200);
    check('the admin walk-in route still works for admins', (await call('POST', '/admin/walk-in', adminToken, { name: 'Sita', phone: '9876500022', doctorId: doctor._id })).status === 201);
    check('the admin can use the reception route too', (await call('POST', '/reception/walk-in', adminToken, { name: 'Gita', doctorId: doctor._id })).status === 201);
    check('patients cannot give tokens', (await call('POST', '/reception/walk-in', patient.token, { name: 'X', doctorId: doctor._id })).status === 403);
    check('doctors cannot use the reception route', (await call('POST', '/reception/walk-in', docToken, { name: 'X', doctorId: doctor._id })).status === 403);
    check('visitors cannot', (await call('POST', '/reception/walk-in', null, { name: 'X', doctorId: doctor._id })).status === 401);

    const pause = await call('POST', '/queue/pause', R, { doctorId: doctor._id, paused: true });
    check('receptionist can pause a queue', pause.status === 200 && pause.data?.paused === true, pause);
    check('and resume it', (await call('POST', '/queue/pause', R, { doctorId: doctor._id, paused: false })).data?.paused === false);
    const call1 = await call('POST', '/queue/call-next', R, { doctorId: doctor._id });
    check('receptionist can call the next patient', call1.status === 200 && call1.data?.patient, call1);
    const id = row.id;
    check('receptionist can mark a patient absent', (await call('POST', `/queue/appointments/${id}/absent`, R)).status === 200);
    check('receptionist can recall them', (await call('POST', `/queue/appointments/${id}/recall`, R)).status === 200);
    check('receptionist can skip', (await call('POST', `/queue/appointments/${id}/skip`, R)).status === 200);
    const edit = await call('PUT', `/queue/appointments/${id}`, R, { reason: 'Fever and cough' });
    check('receptionist can correct the reason', edit.status === 200, edit);
    check('receptionist can cancel a token', (await call('POST', `/queue/appointments/${id}/cancel`, R)).status === 200);

    // ---- what the front desk cannot do: the consultation itself
    const second = (await call('GET', '/queue/admin', R)).data.items.find((i) => i.patient?.name === 'Sita');
    check('cannot start a consultation', (await call('POST', `/queue/appointments/${second.id}/start`, R)).status === 403);
    check('cannot complete a consultation', (await call('POST', `/queue/appointments/${second.id}/complete`, R)).status === 403);
    check('cannot see the doctor pre-visit summary', (await call('GET', `/queue/appointments/${second.id}/summary`, R)).status === 403);

    // ---- nothing medical, financial or administrative
    const closed = [
        ['GET', '/appointments'], ['GET', '/prescriptions'], ['GET', '/reports'], ['GET', '/invoices'], ['GET', '/payments'],
        ['GET', `/medical-records/${patient._id}`], ['GET', '/vitals'], ['GET', '/donors'], ['GET', '/notifications'],
        ['GET', `/users/${patient._id}`], ['GET', '/family'], ['GET', '/emergency/mine'], ['GET', '/places/find'],
        ['GET', '/admin/stats'], ['GET', '/admin/patients'], ['GET', '/admin/appointments'], ['GET', '/admin/payments'], ['GET', '/admin/receptionists'],
        ['POST', '/admin/receptionists'], ['GET', '/doctor/stats'], ['GET', '/doctor/patients'], ['GET', '/doctor/leave'],
        ['POST', '/appointments'], ['POST', '/prescriptions'], ['POST', '/invoices'], ['POST', '/medical-records'],
    ];
    for (const [method, path] of closed) {
        const res = await call(method, path, R, method === 'POST' ? {} : undefined);
        check(`closed to reception: ${method} ${path}`, res.status === 403, res.status);
    }
    check('cannot open the admin history of a patient', (await call('GET', `/admin/patients/${patient._id}/history`, R)).status === 403);
    check('cannot delete users', (await call('DELETE', `/admin/users/${patient._id}`, R)).status === 403);
    check('cannot change appointments the patient way', (await call('PUT', `/appointments/${second.id}`, R, { status: 'completed' })).status === 403);
    check('the doctor list for the booking form is open', (await call('GET', '/users/doctors', R)).status === 200);

    // ---- live updates
    const controller = new AbortController();
    const stream = await fetch(`${base}/api/queue/stream`, { headers: { Authorization: `Bearer ${R}` }, signal: controller.signal });
    check('live queue stream is open to reception', stream.status === 200 && /event-stream/.test(stream.headers.get('content-type') || ''));
    controller.abort();

    // ---- walk-ins respect doctor leave
    await call('POST', `/admin/doctors/${doctor._id}/leave`, adminToken, { from: today(), to: today() });
    const blocked = await call('POST', '/reception/walk-in', R, { name: 'Late Comer', doctorId: doctor._id });
    check('walk-in for a doctor on leave today is refused', blocked.status === 409, blocked);

    // ---- own password: strong rule, old logins end
    const own = await call('PUT', '/auth/change-password', R, { currentPassword: strong, newPassword: 'short1' });
    check('a weak new password is refused', own.status === 400);
    await sleep(1100);
    const changed = await call('PUT', '/auth/change-password', R, { currentPassword: strong, newPassword: `${strong}x` });
    check('receptionist changes their own password', changed.success === true && Boolean(changed.token), changed);
    check('the old login stopped', (await call('GET', '/auth/profile', R)).status === 401);
    check('the new login works', (await call('GET', '/auth/profile', changed.token)).status === 200);
    const log = await call('GET', '/auth/security-log', changed.token);
    check('their security log is available', log.success === true);

    // ---- admin edits and removes
    const rid = made.data._id;
    check('admin cannot give a weak password', (await call('PUT', `/admin/receptionists/${rid}`, adminToken, { password: 'abc' })).status === 400);
    check('email cannot be taken from someone else', (await call('PUT', `/admin/receptionists/${rid}`, adminToken, { email: 'pat1@fixture.com' })).status === 409);
    await sleep(1100);
    const upd = await call('PUT', `/admin/receptionists/${rid}`, adminToken, { name: 'Front Desk 2', password: `${strong}z` });
    check('admin updates name and password', upd.success === true && upd.data?.name === 'Front Desk 2', upd);
    check('the old session ended with the password reset', (await call('GET', '/auth/profile', changed.token)).status === 401);
    const again = await call('POST', '/auth/login', null, { email: 'desk@fixture.com', password: `${strong}z` });
    check('the new password signs in', again.role === 'receptionist');
    check('updating a doctor id here is a 404', (await call('PUT', `/admin/receptionists/${doctor._id}`, adminToken, { name: 'Nope' })).status === 404);
    check('admin removes the account', (await call('DELETE', `/admin/users/${rid}`, adminToken)).status === 200);
    check('the removed account cannot sign in', (await call('POST', '/auth/login', null, { email: 'desk@fixture.com', password: `${strong}z` })).status === 401);
    check('its old login is refused', (await call('GET', '/queue/admin', again.token)).status === 401);
});
