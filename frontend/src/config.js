const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

// A free server sleeps when unused: start waking it as soon as the site opens,
// so it is ready (or nearly) by the time someone signs in.
// `serverState` lets screens show whether it is still waking up.
export const serverState = { ready: false, listeners: new Set() };

const markReady = () => {
    serverState.ready = true;
    serverState.listeners.forEach((fn) => fn(true));
};

const wake = async (tries = 0) => {
    try {
        const response = await fetch(API_BASE_URL, { cache: 'no-store' });
        // A sleeping server may answer 502/503 first; only a real answer counts
        if (response.ok) return markReady();
    } catch { /* still starting */ }
    if (tries < 40) setTimeout(() => wake(tries + 1), 3000);
};
wake();

export default API_BASE_URL;
