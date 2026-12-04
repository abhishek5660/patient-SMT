const { sendEmail, isEmailConfigured } = require('./sendEmail');

const isDevelopment = () => process.env.NODE_ENV === 'development';

// Links in emails are built from server settings only, never from the request
const frontendUrl = () => (process.env.FRONTEND_URL || (isDevelopment() ? 'http://localhost:5173' : '')).replace(/\/+$/, '');

// 'email' when real email works, 'console' on a developer machine without it
const deliveryMode = () => {
    if (isEmailConfigured() && frontendUrl()) return 'email';
    return isDevelopment() ? 'console' : 'unavailable';
};

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Delivers a single-use link to the owner of an email address
const sendLink = async ({ to, name, subject, intro, action, link, minutes }) => {
    const mode = deliveryMode();
    if (mode === 'email') {
        const lasts = minutes >= 60 ? `${Math.round(minutes / 60)} hours` : `${minutes} minutes`;
        await sendEmail({
            to,
            name,
            subject,
            html: `<p>Hello ${escapeHtml(name)},</p>
                <p>${escapeHtml(intro)}</p>
                <p><a href="${link}">${escapeHtml(action)}</a></p>
                <p>The link works once and expires in ${lasts}. If you were not expecting this, ignore this email.</p>`
        });
    } else if (mode === 'console') {
        console.log(`\n${subject} - for ${to} (email is not set up, so the link is shown here):\n${link}\n`);
    } else {
        throw new Error('Email is not set up (BREVO_API_KEY, MAIL_FROM, FRONTEND_URL)');
    }
    return mode;
};

module.exports = { sendLink, deliveryMode, frontendUrl };
