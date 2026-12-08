const { createNotification } = require('../controllers/notificationController');
const { sendEmail, isEmailConfigured } = require('./sendEmail');
const { sendSms, isSmsConfigured } = require('./sms');
const { publishNotification } = require('./realtime');

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// In-app notification always; email and SMS when they are set up. Email and SMS
// run in the background so a slow provider never delays a booking or a call.
const notifyPatient = async (patient, { title, message, type = 'info', lines = [] }) => {
    await createNotification(patient._id, title, message, type);
    publishNotification(patient._id);

    if (isEmailConfigured() && patient.email) {
        const details = lines.map(([label, value]) => `<tr><td style="padding:4px 16px 4px 0">${escapeHtml(label)}</td><td><b>${escapeHtml(value)}</b></td></tr>`).join('');
        sendEmail({
            to: patient.email,
            name: patient.name,
            subject: title,
            html: `<p>Hello ${escapeHtml(patient.name)},</p><p>${escapeHtml(message)}</p>${details ? `<table>${details}</table>` : ''}`
        }).catch((error) => console.error('Queue email failed:', error.message));
    }
    if (isSmsConfigured() && patient.phone) {
        sendSms({ to: patient.phone, message }).catch((error) => console.error('Queue SMS failed:', error.message));
    }
};

module.exports = { notifyPatient };
