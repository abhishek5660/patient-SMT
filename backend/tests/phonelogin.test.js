// Signing up and in with a phone number instead of an email.
const mongoose = require('mongoose');
const { createSuite } = require('./helpers');

const suite = createSuite({ name: 'phonelogin', port: 5037 });
const { call, check, password } = suite;

suite.run(async ({ adminToken }) => {
    const User = require('../models/User');
    const login = (identifier, pw = password) => call('POST', '/auth/login', null, { identifier, password: pw });

    console.log('\n-- email sign-in is unchanged');
    const withEmail = await call('POST', '/auth/register', null, { name: 'Emi Mail', email: 'emi@fixture.com', password, phone: '9811100001' });
    check('sign up with email still works', withEmail.token && withEmail.email === 'emi@fixture.com', withEmail);
    check('sign in with the old "email" field works', (await call('POST', '/auth/login', null, { email: 'emi@fixture.com', password })).token);
    check('sign in with "identifier" as an email works', (await login('emi@fixture.com')).token);
    check('a wrong password is refused', (await login('emi@fixture.com', 'nope-nope-1')).status === 401);

    console.log('\n-- sign up with a phone number only');
    const only = await call('POST', '/auth/register', null, { name: 'Pia Phone', phone: '+91 98765-43210', password });
    check('phone-only sign up works', only.token && only.role === 'patient', only);
    check('no made-up email is shown', only.email === '', only);
    check('the stored number is kept as typed', (await User.findById(only._id)).phone === '+91 98765-43210');
    const me = await call('GET', '/auth/profile', only.token);
    check('the profile shows no email', me.email === '' && me.phone === '+91 98765-43210', me);
    check('nothing to sign up with is refused', (await call('POST', '/auth/register', null, { name: 'Nobody', password })).status === 400);
    check('a short phone number is refused', (await call('POST', '/auth/register', null, { name: 'Short', phone: '12345', password })).status === 400);
    check('the same number cannot sign up twice', (await call('POST', '/auth/register', null, { name: 'Pia Two', phone: '09876543210', password })).status === 400);
    check('a number used by an email account cannot be phone-only', (await call('POST', '/auth/register', null, { name: 'Copy', phone: '98111 00001', password })).status === 400);
    check('doctor role is still allowed', (await call('POST', '/auth/register', null, { name: 'Dr Phone', phone: '9822200002', password, role: 'doctor' })).status === 201);
    check('admin role is still refused', (await call('POST', '/auth/register', null, { name: 'Boss', phone: '9833300003', password, role: 'admin' })).status === 403);

    console.log('\n-- sign in with the phone number');
    for (const typed of ['9876543210', '+91 98765 43210', '098765-43210', '+919876543210', ' 98765 43210 ']) {
        check(`works as "${typed.trim()}"`, (await login(typed)).token);
    }
    const phoneLogin = await login('9876543210');
    check('it is the same account', phoneLogin._id === only._id && phoneLogin.email === '' && phoneLogin.role === 'patient', phoneLogin);
    check('the token works', (await call('GET', '/auth/profile', phoneLogin.token)).name === 'Pia Phone');
    check('a wrong password is refused', (await login('9876543210', 'wrong-pass-1')).status === 401);
    check('an unknown number is refused', (await login('9000000099')).status === 401);
    check('half a number finds nothing', (await login('98765')).status === 401);
    check('the same message for both', (await login('9000000099')).message === (await login('9876543210', 'wrong-pass-1')).message);
    check('an email account signs in by its phone too', (await login('9811100001')).email === 'emi@fixture.com');
    check('query objects are refused', (await call('POST', '/auth/login', null, { identifier: { $ne: null }, password })).status === 400);
    check('an empty name is refused', (await login('')).status === 400);

    console.log('\n-- one number on two accounts');
    await call('POST', '/auth/register', null, { name: 'Dup A', email: 'dupa@fixture.com', password: 'First-pass-1234', phone: '9844400004' });
    await call('POST', '/auth/register', null, { name: 'Dup B', email: 'dupb@fixture.com', password: 'Second-pass-1234', phone: '9844400004' });
    check('the password picks the account', (await login('9844400004', 'First-pass-1234')).email === 'dupa@fixture.com');
    check('the other password picks the other', (await login('9844400004', 'Second-pass-1234')).email === 'dupb@fixture.com');
    await call('POST', '/auth/register', null, { name: 'Dup C', email: 'dupc@fixture.com', password: 'First-pass-1234', phone: '9844400004' });
    check('the same password on two accounts is refused, not guessed', (await login('9844400004', 'First-pass-1234')).status === 401);

    console.log('\n-- who cannot use a phone number');
    await User.updateOne({ email: 'admin@fixture.com' }, { phone: '9855500005' });
    check('admins sign in with email only', (await login('9855500005')).status === 401);
    const { credentials } = require('../utils/noLogin');
    await User.create({ name: 'Family', ...credentials(), role: 'patient', phone: '9866600006', managedBy: only._id });
    check('family records cannot sign in', (await login('9866600006')).status === 401);

    console.log('\n-- the profile of a phone-only account');
    const save = await call('PUT', '/users/profile', only.token, { name: 'Pia Phone', email: '', phone: '+91 98765-43210', address: 'Lane 4' });
    check('saving with the empty email works', save.success === true, save);
    check('the sign-in still works', (await login('9876543210')).token);
    const taken = await call('PUT', '/users/profile', only.token, { phone: '9811100001' });
    check('cannot take a number another account signs in with', taken.status === 400, taken);
    const added = await call('PUT', '/users/profile', only.token, { email: 'pia@fixture.com' });
    check('an email can be added later', added.success === true, added);
    check('then the email signs in', (await login('pia@fixture.com')).token);
    check('and the phone still signs in', (await login('9876543210')).token);
    check('the profile now shows the email', (await call('GET', '/auth/profile', only.token)).email === 'pia@fixture.com');
});
