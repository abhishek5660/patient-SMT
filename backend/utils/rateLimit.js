// Small in-memory limiter for the sign-in and email-link endpoints.
const rateLimit = ({ max, minutes, key = (req) => req.ip, onlyFailures = false }) => {
    const hits = new Map();
    const windowMs = minutes * 60 * 1000;

    return (req, res, next) => {
        const now = Date.now();
        if (hits.size > 5000) {
            for (const [k, v] of hits) if (v.until < now) hits.delete(k);
        }

        const id = key(req);
        let entry = hits.get(id);
        if (!entry || entry.until < now) {
            entry = { count: 0, until: now + windowMs };
            hits.set(id, entry);
        }

        if (entry.count >= max) {
            const wait = Math.ceil((entry.until - now) / 60000);
            return res.status(429).json({ message: `Too many attempts. Please try again in ${wait} minute${wait > 1 ? 's' : ''}.` });
        }

        entry.count += 1;
        if (onlyFailures) {
            res.on('finish', () => {
                if (res.statusCode < 400) hits.delete(id);
            });
        }
        next();
    };
};

module.exports = rateLimit;
