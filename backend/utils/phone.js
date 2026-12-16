// Phone numbers as people type them: "98765 43210", "+91-98765-43210", "09876543210"

// International form used by SMS and WhatsApp, or null when it cannot be one
const toE164 = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return null;
    const digits = raw.replace(/\D/g, '');
    const country = String(process.env.DEFAULT_COUNTRY_CODE || '91').replace(/\D/g, '');
    if (raw.startsWith('+') || raw.startsWith('00')) {
        const full = raw.startsWith('00') ? digits.slice(2) : digits;
        return full.length >= 8 && full.length <= 15 ? `+${full}` : null;
    }
    if (digits.length === 10) return `+${country}${digits}`;
    if (digits.length === 11 && digits.startsWith('0')) return `+${country}${digits.slice(1)}`;
    if (digits.length === 12 && digits.startsWith(country)) return `+${digits}`;
    return null;
};

// The 10 digits that identify an Indian mobile number, whatever the formatting
const lastTen = (value) => {
    const digits = String(value || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : null;
};

// Matches a stored number written in any common way, with or without +91 or 0
const matchingPhone = (ten) => new RegExp(`^[^0-9]*(?:(?:91|0)[^0-9]*)?${ten.split('').join('[^0-9]*')}[^0-9]*$`);

module.exports = { toE164, lastTen, matchingPhone };
