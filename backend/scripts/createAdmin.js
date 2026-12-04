/*
 * Creates or authorizes an Admin directly in the database. Run it from the
 * backend folder. It needs database access, so it is not reachable from the web.
 *
 *   node scripts/createAdmin.js --email you@example.com --name "Your Name"
 *   node scripts/createAdmin.js --list
 *   node scripts/createAdmin.js --email you@example.com --authorize
 *   node scripts/createAdmin.js --email you@example.com --reset-password
 *
 * The password is asked for without being shown. For automated setups it can be
 * given in the ADMIN_PASSWORD environment variable. Never write it into a file.
 */
const path = require('path');
const readline = require('readline');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const User = require('../models/User');
const { newSessionKey } = require('../utils/auth');
const { passwordProblem } = require('../utils/passwordPolicy');

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : '';
};

const ask = (question, hidden = false) => new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question(question, (answer) => {
        rl.close();
        if (hidden) process.stdout.write('\n');
        resolve(answer);
    });
    if (hidden) rl._writeToOutput = () => {};
});

const readPassword = async () => {
    if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
    if (!process.stdin.isTTY) throw new Error('No terminal to ask for the password. Set ADMIN_PASSWORD instead.');
    const first = await ask('New admin password (hidden): ', true);
    const second = await ask('Type it again: ', true);
    if (first !== second) throw new Error('The two passwords do not match');
    return first;
};

const main = async () => {
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set (backend/.env)');
    await mongoose.connect(process.env.MONGO_URI);
    console.log(`Database: ${mongoose.connection.host}/${mongoose.connection.name}`);

    if (flag('list')) {
        const admins = await User.find({ role: 'admin' }).sort('createdAt');
        if (!admins.length) console.log('There are no admin accounts yet.');
        admins.forEach((a) => console.log(`${a.adminAuthorizedAt ? 'authorized    ' : 'NOT authorized'}  ${a.email}  (${a.name})`));
        return;
    }

    const email = (value('email') || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    if (!email) throw new Error('Give the admin email with --email');

    const existing = await User.findOne({ email }).collation({ locale: 'en', strength: 2 }).select('+adminSessionKey');
    if (existing && existing.role !== 'admin') {
        throw new Error(`${email} already belongs to a ${existing.role} account. Use another email.`);
    }

    if (existing) {
        if (!flag('authorize') && !flag('reset-password')) {
            throw new Error(`${email} is already an admin account. Add --authorize to grant access, or --reset-password to set a new password.`);
        }
        if (flag('reset-password')) {
            const password = await readPassword();
            const problem = passwordProblem(password, 'admin');
            if (problem) throw new Error(problem);
            existing.password = password;
        }
        existing.adminAuthorizedAt = existing.adminAuthorizedAt || new Date();
        existing.adminSessionKey = newSessionKey();
        await existing.save();
        console.log(`Admin access granted to ${email}.`);
        return;
    }

    if (flag('authorize')) throw new Error(`There is no account for ${email}`);

    const name = value('name') || process.env.ADMIN_NAME || 'Administrator';
    const password = await readPassword();
    const problem = passwordProblem(password, 'admin');
    if (problem) throw new Error(problem);

    const now = new Date();
    await User.create({
        name,
        email,
        password,
        role: 'admin',
        adminAuthorizedAt: now,
        adminSessionKey: newSessionKey(),
        emailVerifiedAt: now
    });
    console.log(`Admin account created for ${email}.`);
};

main()
    .catch((error) => {
        console.error(`Error: ${error.message}`);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
