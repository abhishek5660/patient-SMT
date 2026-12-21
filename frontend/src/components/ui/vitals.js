// Helpers for blood pressure, heart rate and blood sugar readings.
// The ranges are the usual ones for adults at rest. They are a guide, not a diagnosis.

// 'low', 'normal', 'watch' (a little above the usual) or 'high'
export const bpTone = (systolic, diastolic) => {
    if (systolic == null || diastolic == null) return null;
    if (systolic < 90 || diastolic < 60) return 'low';
    if (systolic >= 140 || diastolic >= 90) return 'high';
    if (systolic >= 130 || diastolic >= 85) return 'watch';
    return 'normal';
};

export const heartTone = (rate) => {
    if (rate == null) return null;
    if (rate < 60) return 'low';
    if (rate > 100) return 'high';
    return 'normal';
};

export const sugarTone = (value, timing) => {
    if (value == null) return null;
    if (value < 70) return 'low';
    // Before eating the usual limits are lower than after a meal
    const fasting = timing === 'fasting';
    if (value >= (fasting ? 126 : 200)) return 'high';
    if (value >= (fasting ? 100 : 140)) return 'watch';
    return 'normal';
};

export const TONE_TEXT = { low: 'Low', normal: 'Normal', watch: 'Slightly high', high: 'High' };

export const TONE_CLASS = {
    low: 'border-sky-600 bg-sky-50 text-sky-800',
    normal: 'border-emerald-700 bg-emerald-50 text-emerald-800',
    watch: 'border-amber-600 bg-amber-50 text-amber-800',
    high: 'border-red-600 bg-red-50 text-red-700',
};

export const TIMING_TEXT = { fasting: 'Before eating', 'after-meal': 'After a meal', random: 'Any time' };

// "5 Jan, 8:30 am"
export const formatWhen = (value) => new Date(value).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const formatDay = (value) => new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short' });

// Value for a datetime-local input, in the phone's own time
export const localInputValue = (date = new Date()) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
