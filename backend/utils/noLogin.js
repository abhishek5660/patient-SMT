// Patient records that cannot sign in: family members and reception walk-ins.
const crypto = require('crypto');

// ".invalid" can never receive mail, so no message or password link can reach it
const DOMAIN = '@no-login.invalid';

// Accounts that sign in with their phone number have no email: this stands in for it
const PHONE_DOMAIN = '@phone-login.invalid';

// True for any stand-in address (never shown, never mailed)
const isNoLogin = (email) => {
    const value = String(email || '');
    return value.endsWith(DOMAIN) || value.endsWith(PHONE_DOMAIN);
};

// True only for family members and walk-ins, who can never sign in
const cannotSignIn = (email) => String(email || '').endsWith(DOMAIN);

const phoneLoginEmail = (tenDigits) => `${tenDigits}${PHONE_DOMAIN}`;

// The account fields every such record needs
const credentials = () => ({
    email: `${crypto.randomBytes(12).toString('hex')}${DOMAIN}`,
    password: crypto.randomBytes(32).toString('hex')
});

module.exports = { isNoLogin, cannotSignIn, phoneLoginEmail, PHONE_DOMAIN, credentials };
