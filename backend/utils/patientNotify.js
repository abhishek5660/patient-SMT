const { createNotification } = require('../controllers/notificationController');
const { sendEmail, isEmailConfigured } = require('./sendEmail');
const { sendSms, sendWhatsapp, isSmsConfigured, isWhatsappConfigured } = require('./sms');
const { compose, languageOf } = require('./messages');
const { publishNotification } = require('./realtime');

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Fields a patient record needs for notifyPatient to work
const NOTIFY_FIELDS = 'name email phone language alertChannels';

// In-app notification always; email, SMS and WhatsApp when they are set up and the
// patient wants them. They run in the background so a slow provider never delays a
// booking or a call. Give either ready text ({ title, message }) or a template name
// ({ key, params }) to have the text written in the patient's language.
const notifyPatient = async (patient, notice) => {
    const { type = 'info', email = true } = notice;
    const written = notice.key ? compose(patient.language, notice.key, notice.params) : notice;
    const { title, message } = written;
    const lines = written.lines || notice.lines || [];
    await createNotification(patient._id, title, message, type);
    publishNotification(patient._id);

    if (email && isEmailConfigured() && patient.email) {
        const details = lines.map(([label, value]) => `<tr><td style="padding:4px 16px 4px 0">${escapeHtml(label)}</td><td><b>${escapeHtml(value)}</b></td></tr>`).join('');
        sendEmail({
            to: patient.email,
            name: patient.name,
            subject: title,
            html: `<p>Hello ${escapeHtml(patient.name)},</p><p>${escapeHtml(message)}</p>${details ? `<table>${details}</table>` : ''}`
        }).catch((error) => console.error('Queue email failed:', error.message));
    }
    const text = `MedCare: ${message}`;
    if (patient.phone && patient.alertChannels?.sms !== false && isSmsConfigured()) {
        sendSms({ to: patient.phone, message: text }).catch((error) => console.error('Queue SMS failed:', error.message));
    }
    if (patient.phone && patient.alertChannels?.whatsapp === true && isWhatsappConfigured()) {
        sendWhatsapp({ to: patient.phone, message: text }).catch((error) => console.error('Queue WhatsApp failed:', error.message));
    }
};

module.exports = { notifyPatient, NOTIFY_FIELDS, languageOf };
