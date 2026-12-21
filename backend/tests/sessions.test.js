// Logins ending (password change, "sign out of all devices"), CORS and basic role guards.
const jwt = require('jsonwebtoken');
const { createSuite } = require('./helpers');

const suite = createSuite({ name: 'sessions', port: 5031 });
const { call, check, base, password } = suite;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

suite.run(async ({ adminToken }) => {
    // ---- people
    const reg = await call('POST', '/auth/register', null, { name: 'Pat One', email: 'pat1@fixture.com', password, phone: '9876543210', age: 30, gender: 'Male' });
    check('patient registers', Boolean(reg.token), reg);
    const doc = await call('POST', '/admin/doctors', adminToken, { name: 'Doc One', email: 'doc1@fixture.com', password, specialization: 'General', experience: 5, consultationFee: 100, qualifications: 'MBBS' });
    check('doctor made by admin', doc.success === true, doc);

    // ---- token lifetimes
    const lifetime = (t) => { const d = jwt.decode(t); return Math.round((d.exp - d.iat) / 86400); };
    const patientLogin = await call('POST', '/auth/login', null, { email: 'pat1@fixture.com', password });
    const doctorLogin = await call('POST', '/auth/login', null, { email: 'doc1@fixture.com', password });
    check('patient login lasts 30 days', lifetime(patientLogin.token) === 30);
    check('doctor login lasts 7 days', lifetime(doctorLogin.token) === 7);
    check('admin login still 1 day', lifetime(adminToken) === 1);

    // ---- password change ends older logins (patient)
    await wait(1100); // tokens are dated to the second
    const phone = patientLogin.token;
    const laptop = (await call('POST', '/auth/login', null, { email: 'pat1@fixture.com', password })).token;
    check('both devices work first', (await call('GET', '/auth/profile', phone)).status === 200 && (await call('GET', '/auth/profile', laptop)).status === 200);
    await wait(1100);
    const changed = await call('PUT', '/auth/change-password', phone, { currentPassword: password, newPassword: `${password}x` });
    check('password changed', changed.success === true, changed);
    check('change returns a fresh login', Boolean(changed.token));
    check('old phone login stopped', (await call('GET', '/auth/profile', phone)).status === 401);
    check('old laptop login stopped', (await call('GET', '/auth/profile', laptop)).status === 401);
    check('old login gets a clear message', /sign in again/i.test((await call('GET', '/auth/profile', laptop)).message || ''));
    check('fresh login keeps working', (await call('GET', '/auth/profile', changed.token)).status === 200);
    check('new password signs in', Boolean((await call('POST', '/auth/login', null, { email: 'pat1@fixture.com', password: `${password}x` })).token));

    // ---- password change through the profile form does the same and returns a fresh login
    await wait(1100);
    const deviceA = (await call('POST', '/auth/login', null, { email: 'pat1@fixture.com', password: `${password}x` })).token;
    await wait(1100);
    const viaProfile = await call('PUT', '/users/profile', deviceA, { password: `${password}y` });
    check('profile password change ok', viaProfile.success === true, viaProfile);
    check('profile change returns a fresh login', Boolean(viaProfile.token));
    check('old login stopped after profile change', (await call('GET', '/auth/profile', deviceA)).status === 401);
    check('fresh login works after profile change', (await call('GET', '/auth/profile', viaProfile.token)).status === 200);
    check('profile edits without a password do not end logins', (await call('PUT', '/users/profile', viaProfile.token, { name: 'Pat Renamed' })).status === 200 && (await call('GET', '/auth/profile', viaProfile.token)).status === 200);

    // ---- sign out of all devices
    await wait(1100);
    const d1 = (await call('POST', '/auth/login', null, { email: 'pat1@fixture.com', password: `${password}y` })).token;
    const d2 = (await call('POST', '/auth/login', null, { email: 'pat1@fixture.com', password: `${password}y` })).token;
    await wait(1100);
    check('visitor cannot sign out everywhere', (await call('POST', '/auth/logout-all', null)).status === 401);
    const out = await call('POST', '/auth/logout-all', d1);
    check('sign out everywhere works', out.success === true && Boolean(out.token), out);
    check('other device is out', (await call('GET', '/auth/profile', d2)).status === 401);
    check('this device got a fresh login', (await call('GET', '/auth/profile', out.token)).status === 200);
    const log = await call('GET', '/auth/security-log', out.token);
    check('security log records it', JSON.stringify(log.data).includes('signed_out_everywhere'));

    // ---- doctors get the same treatment, without touching other people
    await wait(1100);
    const docOld = (await call('POST', '/auth/login', null, { email: 'doc1@fixture.com', password })).token;
    await wait(1100);
    const docOut = await call('POST', '/auth/logout-all', docOld);
    check('doctor can sign out everywhere', docOut.success === true, docOut);
    check('doctor old login stopped', (await call('GET', '/auth/profile', docOld)).status === 401);
    check('another person was not affected', (await call('GET', '/auth/profile', out.token)).status === 200);

    // ---- admin is untouched
    const adminOut = await call('POST', '/auth/logout-all', adminToken);
    check('admin cannot use sign-out-everywhere', adminOut.status === 403, adminOut.status);
    check('admin login still works', (await call('GET', '/auth/profile', adminToken)).status === 200);

    // ---- a token for a person who was removed or forged
    const forged = jwt.sign({ id: '64b000000000000000000000' }, 'wrong-secret');
    check('forged login refused', (await call('GET', '/auth/profile', forged)).status === 401);

    // ---- CORS (development: localhost allowed, strangers not)
    const origin = async (value) => (await fetch(`${base}/api/auth/profile`, { headers: value ? { Origin: value } : {} })).headers.get('access-control-allow-origin');
    check('no CORS header for a stranger', (await origin('https://evil.example')) === null);
    check('localhost allowed in development', (await origin('http://localhost:5173')) === 'http://localhost:5173');
    check('plain requests are not blocked', (await fetch(`${base}/api/auth/profile`)).status === 401);
});
