const crypto = require('crypto');

// A long random code: safe to put in a link because it cannot be guessed
const newCode = () => crypto.randomBytes(16).toString('hex');
const isCode = (value) => /^[a-f0-9]{32}$/.test(String(value || ''));

module.exports = { newCode, isCode };
