// Sends email through the Brevo HTTPS API. It works on hosts that block SMTP
// ports and needs no extra package.
// Required settings: BREVO_API_KEY and MAIL_FROM (a sender verified in Brevo).

const isEmailConfigured = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM);

const sendEmail = async ({ to, name, subject, html }) => {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
            'api-key': process.env.BREVO_API_KEY,
            'content-type': 'application/json',
            accept: 'application/json'
        },
        body: JSON.stringify({
            sender: { email: process.env.MAIL_FROM, name: process.env.MAIL_FROM_NAME || 'MedCare' },
            to: [{ email: to, name }],
            subject,
            htmlContent: html
        })
    });

    if (!response.ok) {
        throw new Error(`Email service answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
    }
};

module.exports = { sendEmail, isEmailConfigured };
