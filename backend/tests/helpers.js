// Shared pieces for the API tests: start the real server on a throwaway database,
// make an admin, and run checks. Needs a MongoDB reachable at MONGO_TEST_URI
// (default mongodb://localhost:27017). Each test uses its own database and drops it at the end.
const { spawn, execFileSync } = require('child_process');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const mongoose = require('mongoose');

// Random per run, so no password is ever written in a file
const password = `Fixture-${crypto.randomBytes(5).toString('hex')}-9A`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const createSuite = ({ name, port, extraEnv = {} }) => {
    const mongoBase = (process.env.MONGO_TEST_URI || 'mongodb://localhost:27017').replace(/\/+$/, '');
    const mongoUri = `${mongoBase}/pms_test_${name}`;
    const base = `http://localhost:${port}`;
    const env = {
        ...process.env,
        MONGO_URI: mongoUri,
        PORT: String(port),
        NODE_ENV: 'development',
        JWT_SECRET: `test-secret-${name}`,
        BREVO_API_KEY: '',
        FRONTEND_URL: '',
        CLINIC_TIMEZONE: 'Asia/Kolkata',
        ...extraEnv,
    };
    let passed = 0;
    const failed = [];
    let log = '';
    let server;

    const check = (label, ok, extra) => {
        if (ok) passed += 1;
        else failed.push(label + (extra !== undefined ? ` -> ${JSON.stringify(extra)}` : ''));
    };

    const call = async (method, url, token, body, headers = {}) => {
        const res = await fetch(`${base}/api${url}`, {
            method,
            headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
            body: body ? JSON.stringify(body) : undefined,
        });
        return { status: res.status, headers: res.headers, ...(await res.json().catch(() => ({}))) };
    };

    const start = async () => {
        await mongoose.connect(mongoUri);
        await mongoose.connection.db.dropDatabase();
        server = spawn('node', ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
        server.stdout.on('data', (d) => { log += d; });
        server.stderr.on('data', (d) => { log += d; });
        for (let i = 0; i < 80; i += 1) {
            try { await fetch(`${base}/`); break; } catch { await sleep(250); }
        }
        execFileSync('node', ['scripts/createAdmin.js', '--email', 'admin@fixture.com', '--name', 'Test Admin'], {
            cwd: root, env: { ...env, ADMIN_PASSWORD: password }, stdio: 'pipe',
        });
        const login = await call('POST', '/auth/login', null, { email: 'admin@fixture.com', password });
        return { adminToken: login.token };
    };

    const finish = async () => {
        if (server) server.kill();
        await mongoose.connection.db?.dropDatabase().catch(() => {});
        await mongoose.disconnect();
        console.log(`\n${name}: ${passed} passed, ${failed.length} failed`);
        failed.forEach((f) => console.log('  FAIL', f));
        return failed.length === 0;
    };

    // Runs the body, always cleans up, and exits with the result
    const run = async (body) => {
        let ok = false;
        try {
            const state = await start();
            await body(state);
            check('no server errors in the log', !/Unhandled|TypeError|ReferenceError/.test(log), log.split('\n').filter((l) => /Error/.test(l)).slice(0, 3));
        } catch (error) {
            failed.push(`test crashed: ${error.stack || error}`);
        } finally {
            ok = await finish();
        }
        process.exit(ok ? 0 : 1);
    };

    return { run, call, check, base, password, env, getLog: () => log };
};

module.exports = { createSuite, password, sleep };
