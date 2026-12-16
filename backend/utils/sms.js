// Text and WhatsApp messages through Twilio. Nothing is sent until the keys are set.
//
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN      your Twilio account
//   TWILIO_SMS_FROM  or TWILIO_MESSAGING_SERVICE_SID   sender for text messages
//   TWILIO_WHATSAPP_FROM                         e.g. whatsapp:+14155238886
//
// For another provider, replace `post` below; the rest of the app only calls
// sendSms and sendWhatsapp.
const { toE164 } = require('./phone');

const settings = () => ({
    sid: process.env.TWILIO_ACCOUNT_SID,
    token: process.env.TWILIO_AUTH_TOKEN,
    smsFrom: process.env.TWILIO_SMS_FROM,
    service: process.env.TWILIO_MESSAGING_SERVICE_SID,
    whatsappFrom: process.env.TWILIO_WHATSAPP_FROM,
    base: process.env.TWILIO_API_BASE || 'https://api.twilio.com'
});

const isSmsConfigured = () => {
    const s = settings();
    return Boolean(s.sid && s.token && (s.smsFrom || s.service));
};

const isWhatsappConfigured = () => {
    const s = settings();
    return Boolean(s.sid && s.token && s.whatsappFrom);
};

const post = async (fields) => {
    const s = settings();
    const response = await fetch(`${s.base}/2010-04-01/Accounts/${encodeURIComponent(s.sid)}/Messages.json`, {
        method: 'POST',
        headers: {
            Authorization: `Basic ${Buffer.from(`${s.sid}:${s.token}`).toString('base64')}`,
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams(fields),
        signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        throw new Error(`Twilio ${response.status}${detail.message ? `: ${detail.message}` : ''}`);
    }
    return true;
};

// Returns false when the channel is off or the number is unusable; throws if the provider refuses
const sendSms = async ({ to, message }) => {
    const number = toE164(to);
    if (!isSmsConfigured() || !number) return false;
    const s = settings();
    return post({
        To: number,
        Body: String(message).slice(0, 700),
        ...(s.service ? { MessagingServiceSid: s.service } : { From: s.smsFrom })
    });
};

const sendWhatsapp = async ({ to, message }) => {
    const number = toE164(to);
    if (!isWhatsappConfigured() || !number) return false;
    const from = settings().whatsappFrom;
    return post({
        To: `whatsapp:${number}`,
        From: from.startsWith('whatsapp:') ? from : `whatsapp:${from}`,
        Body: String(message).slice(0, 1500)
    });
};

module.exports = { sendSms, sendWhatsapp, isSmsConfigured, isWhatsappConfigured };
