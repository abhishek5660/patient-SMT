// Map links. Pictures come from OpenStreetMap; directions open in Google Maps.
const valid = (lat, lng) => (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null);

// Reads "31.10, 77.17" or a full Google Maps link
export const parsePoint = (text) => {
    const value = String(text || '').trim();
    const number = '(-?\\d{1,3}(?:\\.\\d+)?)';
    const patterns = [
        `!3d${number}!4d${number}`, // the pin itself
        `[?&](?:q|query|ll|destination)=${number}(?:,|%2C)\\s*${number}`,
        `@${number},${number}`, // the middle of the view
        `^${number}\\s*,\\s*${number}$`
    ];
    for (const pattern of patterns) {
        const found = value.match(new RegExp(pattern));
        if (found) return valid(Number(found[1]), Number(found[2]));
    }
    return null;
};

export const hasPoint = (place) => Number.isFinite(place?.lat) && Number.isFinite(place?.lng);

export const directionsUrl = (place, words = '') => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(hasPoint(place) ? `${place.lat},${place.lng}` : words)}`;

export const searchUrl = (words) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(words)}`;

// `span` is how much ground is shown, in degrees
export const embedUrl = ({ lat, lng }, span, marker) => {
    const box = [lng - span, lat - span / 2, lng + span, lat + span / 2].map((n) => n.toFixed(5)).join(',');
    return `https://www.openstreetmap.org/export/embed.html?bbox=${box}&layer=mapnik${marker ? `&marker=${lat},${lng}` : ''}`;
};
