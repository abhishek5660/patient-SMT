// Map points, and finding a place by its name with OpenStreetMap's free search.
const BASE = () => process.env.GEOCODE_URL || 'https://nominatim.openstreetmap.org/search';

// Returns { lat, lng }, null when both are empty, or false when the input is wrong
const readPoint = (lat, lng) => {
    const empty = (v) => v === undefined || v === null || v === '';
    if (empty(lat) && empty(lng)) return null;
    const a = Number(lat);
    const b = Number(lng);
    if (empty(lat) || empty(lng) || !Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) return false;
    return { lat: Math.round(a * 1e6) / 1e6, lng: Math.round(b * 1e6) / 1e6 };
};

// The free service allows one question a second, so answers are remembered
const cache = new Map();
let turn = Promise.resolve();
let lastAsked = 0;

const ask = async (name) => {
    const wait = lastAsked + 1100 - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastAsked = Date.now();
    const params = new URLSearchParams({ q: name, format: 'jsonv2', limit: '1', countrycodes: 'in' });
    const res = await fetch(`${BASE()}?${params}`, {
        headers: { 'User-Agent': 'MedCare-clinic-app/1.0' },
        signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) throw new Error(`Place search answered ${res.status}`);
    const [first] = await res.json();
    const point = first && readPoint(first.lat, first.lon);
    return point ? { ...point, name: String(first.display_name || name).slice(0, 200) } : null;
};

const findPlace = (text) => {
    const name = String(text || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    const key = name.toLowerCase();
    if (!key) return Promise.resolve(null);
    if (cache.has(key)) return Promise.resolve(cache.get(key));

    const run = turn.then(async () => {
        if (cache.has(key)) return cache.get(key);
        const found = await ask(name);
        if (cache.size >= 500) cache.delete(cache.keys().next().value);
        cache.set(key, found);
        return found;
    });
    turn = run.catch(() => {});
    return run;
};

module.exports = { readPoint, findPlace };
