// Patient records that cannot sign in: family members and reception walk-ins.
const crypto = require('crypto');

// ".invalid" can never receive mail, so no message or password link can reach it
const DOMAIN = '@no-login.invalid';

const isNoLogin = (email) => String(email || '').endsWith(DOMAIN);

// The account fields every such record needs
const credentials = () => ({
    email: `${crypto.randomBytes(12).toString('hex')}${DOMAIN}`,
    password: crypto.randomBytes(32).toString('hex')
});

module.exports = { isNoLogin, credentials };
