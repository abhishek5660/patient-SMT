// Which websites may call this API from a browser: the MedCare frontend (FRONTEND_URL,
// more than one can be listed with commas) and, outside production, localhost.
// If FRONTEND_URL is missing in production, everything stays allowed (and a warning is
// printed) so a forgotten setting cannot take the live site down.
const clean = (url) => String(url || '').trim().replace(/\/+$/, '').toLowerCase();

// The live MedCare site (render.yaml). Always allowed, so a wrong or missing FRONTEND_URL
// on the host can never lock the real site out of its own API.
const OWN_SITES = ['https://patient-smt-frontend.onrender.com'];

const allowedOrigins = (env = process.env) => String(env.FRONTEND_URL || '').split(',').map(clean).filter(Boolean);

const isLocal = (origin) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);

const originAllowed = (origin, env = process.env) => {
    if (!origin) return true; // not a browser (the host's health check, curl, the server itself)
    const list = allowedOrigins(env);
    const production = env.NODE_ENV === 'production';
    if (production && list.length === 0) return true;
    const value = clean(origin);
    return list.includes(value) || OWN_SITES.includes(value) || (!production && isLocal(value));
};

const corsOptions = (env = process.env) => {
    if (env.NODE_ENV === 'production' && allowedOrigins(env).length === 0) {
        console.warn('FRONTEND_URL is not set: the API accepts requests from any website. Set it to the MedCare frontend address.');
    }
    return {
        // The browser remembers the CORS permission, so it does not ask again before every request
        maxAge: 7200,
        origin: (origin, done) => done(null, originAllowed(origin, env)),
    };
};

module.exports = { corsOptions, originAllowed, allowedOrigins };
