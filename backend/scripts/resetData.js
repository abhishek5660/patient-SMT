/*
 * Clears all test data from a database and keeps only the admin accounts.
 * It needs database access, so it is not reachable from the web. Run it from the backend folder.
 *
 *   node scripts/resetData.js              only counts what would be deleted (nothing is changed)
 *   node scripts/resetData.js --delete     saves a backup file, asks you to type the database name, then deletes
 *
 * Deleted:  patients, doctors, receptionists, appointments, tokens, prescriptions, reports, bills,
 *           payments, health readings, reviews, notifications, uploaded files, health camps
 * Kept:     admin accounts (and their sign-in), admin invitations, clinic location, departments
 *
 * Options:  --keep-health-camps   keep the health camp posts
 *           --no-backup           do not write the backup file (not recommended)
 *           --confirm <dbname>    give the confirmation in the command (for scripts)
 *
 * The database is taken from MONGO_URI (backend/.env, or set it for one command). The backup is written to
 * backend/backups/ and holds personal data: keep it private and delete it when no longer needed.
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const mongoose = require('mongoose');
const { EJSON } = mongoose.mongo.BSON;
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const User = require('../models/User');
const models = {
    appointments: require('../models/Appointment'),
    queues: require('../models/DoctorQueue'),
    queueLog: require('../models/QueueActivity'),
    invoices: require('../models/Invoice'),
    payments: require('../models/Payment'),
    medicalRecords: require('../models/MedicalRecord'),
    prescriptions: require('../models/Prescription'),
    reports: require('../models/Report'),
    vitals: require('../models/Vital'),
    reviews: require('../models/Review'),
    notifications: require('../models/Notification'),
    files: require('../models/StoredFile'),
    healthCamps: require('../models/HealthPost'),
};

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : '';
};

const ask = (question) => new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => { rl.close(); resolve(answer.trim()); });
});

const main = async () => {
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set (backend/.env)');
    await mongoose.connect(process.env.MONGO_URI);
    const dbName = mongoose.connection.name;
    console.log(`Database: ${mongoose.connection.host}/${dbName}\n`);

    const admins = await User.countDocuments({ role: 'admin' });
    if (!admins) throw new Error('This database has no admin account. Stopping, because nobody could sign in afterwards.');

    const keepCamps = flag('keep-health-camps');
    const targets = Object.entries(models).filter(([key]) => !(keepCamps && key === 'healthCamps'));
    const userFilter = { role: { $ne: 'admin' } };

    const counts = { users: await User.countDocuments(userFilter) };
    for (const [key, model] of targets) counts[key] = await model.countDocuments({});
    console.log('Will be deleted:');
    Object.entries(counts).forEach(([key, n]) => console.log(`  ${key.padEnd(16)} ${n}`));
    console.log(`\nWill be kept: ${admins} admin account(s), admin invitations, clinic location, departments`);

    if (!flag('delete')) {
        console.log('\nNothing was changed. To delete, run again with --delete');
        return;
    }

    if (!flag('no-backup')) {
        const dump = { database: dbName, savedAt: new Date().toISOString(), users: await User.find(userFilter).select('+password +daysOff').lean() };
        for (const [key, model] of targets) dump[key] = await model.find({}).lean();
        const dir = path.join(__dirname, '..', 'backups');
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, `backup-${dbName}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
        fs.writeFileSync(file, EJSON.stringify(dump, null, 1));
        console.log(`\nBackup saved: ${file}`);
    }

    const typed = value('confirm') || (process.stdin.isTTY ? await ask(`\nThis cannot be undone. Type the database name (${dbName}) to continue: `) : '');
    if (typed !== dbName) {
        console.log('Confirmation did not match. Nothing was deleted.');
        process.exitCode = 1;
        return;
    }

    const removed = { users: (await User.deleteMany(userFilter)).deletedCount };
    for (const [key, model] of targets) removed[key] = (await model.deleteMany({})).deletedCount;
    console.log('\nDeleted:');
    Object.entries(removed).forEach(([key, n]) => console.log(`  ${key.padEnd(16)} ${n}`));
    console.log(`Done. ${await User.countDocuments({ role: 'admin' })} admin account(s) remain.`);
};

main()
    .catch((error) => { console.error(`Error: ${error.message}`); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
