// A "queue day" is a calendar day at the clinic, wherever the server runs.
const zone = () => process.env.CLINIC_TIMEZONE || 'Asia/Kolkata';

// '2026-12-08' for any instant
const dayOf = (date) => new Intl.DateTimeFormat('en-CA', {
    timeZone: zone(), year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date(date));

const today = () => dayOf(Date.now());

const readableDate = (date, locale = 'en-IN') => new Intl.DateTimeFormat(locale, {
    timeZone: zone(), weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
}).format(new Date(date));

const readableTime = (date, locale = 'en-IN') => new Intl.DateTimeFormat(locale, {
    timeZone: zone(), hour: 'numeric', minute: '2-digit', hour12: true
}).format(new Date(date));

module.exports = { dayOf, today, readableDate, readableTime };
