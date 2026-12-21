// "When should I leave home?" Straight-line distance to the clinic, made a little longer
// for real roads, divided by an everyday speed. It is a guide, not a map route.

export const MODES = [
    { key: 'walk', label: 'On foot', kmh: 4.5 },
    { key: 'bike', label: 'Bike or auto', kmh: 25 },
    { key: 'car', label: 'Car or bus', kmh: 20 },
];
export const ROAD_FACTOR = 1.3; // roads are longer than a straight line
export const BUFFER_MINUTES = 10; // time to park, walk in and sit down

const rad = (deg) => (deg * Math.PI) / 180;

export const distanceKm = (from, to) => {
    const dLat = rad(to.lat - from.lat);
    const dLng = rad(to.lng - from.lng);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const travelMinutes = (km, modeKey) => {
    const mode = MODES.find((m) => m.key === modeKey) || MODES[1];
    return Math.max(1, Math.ceil(((km * ROAD_FACTOR) / mode.kmh) * 60));
};

// Minutes from now until the patient should set off (0 or less means: go now)
export const leaveInMinutes = (waitMinutes, travel) => Math.round(Number(waitMinutes) - travel - BUFFER_MINUTES);

export const validPoint = (p) => Number.isFinite(Number(p?.lat)) && Number.isFinite(Number(p?.lng)) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
