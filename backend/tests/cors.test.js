// Which websites may call the API from a browser (no database needed).
const { originAllowed } = require('../utils/corsPolicy');

let passed = 0;
const failed = [];
const check = (label, got, want) => { if (got === want) passed += 1; else failed.push(`${label} -> got ${got}, wanted ${want}`); };

const LIVE = 'https://patient-smt-frontend.onrender.com';
const prod = { NODE_ENV: 'production', FRONTEND_URL: `${LIVE}/` };
check('frontend allowed (trailing slash in the setting is fine)', originAllowed(LIVE, prod), true);
check('capital letters do not matter', originAllowed('https://Patient-SMT-Frontend.onrender.com', prod), true);
check('a stranger is blocked', originAllowed('https://evil.example', prod), false);
check('a look-alike address is blocked', originAllowed(`${LIVE}.evil.example`, prod), false);
check('a look-alike prefix is blocked', originAllowed(`https://evil-${LIVE.slice(8)}`, prod), false);
check('http version of the site is blocked', originAllowed(LIVE.replace('https', 'http'), prod), false);
check('localhost is blocked in production', originAllowed('http://localhost:5173', prod), false);
check('requests without an Origin (health checks, curl) pass', originAllowed(undefined, prod), true);

const odd = { NODE_ENV: 'production', FRONTEND_URL: 'https://something-else.example' };
check('the live site stays allowed even if FRONTEND_URL is wrong', originAllowed(LIVE, odd), true);
check('the listed site is allowed', originAllowed('https://something-else.example', odd), true);
check('a stranger is still blocked then', originAllowed('https://evil.example', odd), false);

check('two sites can be listed', originAllowed('https://b.example', { NODE_ENV: 'production', FRONTEND_URL: 'https://a.example, https://b.example' }), true);
check('production with no setting stays open (never locks the site out)', originAllowed('https://anything.example', { NODE_ENV: 'production' }), true);

check('development: localhost allowed', originAllowed('http://localhost:5173', { NODE_ENV: 'development' }), true);
check('development: 127.0.0.1 allowed', originAllowed('http://127.0.0.1:3000', { NODE_ENV: 'development' }), true);
check('development: a stranger is blocked', originAllowed('https://evil.example', { NODE_ENV: 'development', FRONTEND_URL: 'http://localhost:5173' }), false);
check('development: localhost look-alike is blocked', originAllowed('http://localhost.evil.example', { NODE_ENV: 'development' }), false);

console.log(`\ncors: ${passed} passed, ${failed.length} failed`);
failed.forEach((f) => console.log('  FAIL', f));
process.exit(failed.length ? 1 : 0);
