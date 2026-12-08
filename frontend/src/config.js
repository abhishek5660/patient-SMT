const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
// A free server sleeps when unused: start waking it as soon as the site opens,
// so it is ready (or nearly) by the time someone signs in.
fetch(API_BASE_URL).catch(() => {});

export default API_BASE_URL;

