// Video visits: the doctor's own meeting room if they saved one, else a private Jitsi room
const User = require('../models/User');

const HOSTS = [/^meet\.google\.com$/, /^meet\.jit\.si$/, /(^|\.)zoom\.us$/, /^teams\.microsoft\.com$/, /^teams\.live\.com$/];

// '' for empty, the cleaned link if it is a known video service, otherwise null
const cleanLink = (value) => {
    const text = String(value || '').trim();
    if (!text) return '';
    try {
        const url = new URL(text);
        const known = url.protocol === 'https:' && !url.username && !url.password && HOSTS.some((host) => host.test(url.hostname));
        return known && text.length <= 300 ? url.href : null;
    } catch {
        return null;
    }
};

const joinLink = async (appointment) => {
    const doctor = await User.findById(appointment.doctor).select('+meetingLink').lean();
    return doctor?.meetingLink || `https://meet.jit.si/MedCare-${appointment.videoRoom}`;
};

module.exports = { cleanLink, joinLink };
