// Which family member the signed-in patient is looking after right now.
// Kept per tab, so one tab can never silently switch another to a different person.
import axios from 'axios';
import API_BASE_URL from './config';

const KEY = 'member';
// The same places the server accepts it
const PATHS = ['/api/appointments', '/api/prescriptions', '/api/queue/mine', '/api/reports', '/api/invoices', '/api/payments', '/api/reviews', '/api/emergency', '/api/medical-records', '/api/vitals'];

export const getMember = () => {
    try {
        return JSON.parse(sessionStorage.getItem(KEY));
    } catch {
        return null;
    }
};

export const setMember = (member) => {
    if (member) sessionStorage.setItem(KEY, JSON.stringify({ id: member.id, name: member.name }));
    else sessionStorage.removeItem(KEY);
    window.dispatchEvent(new Event('member-change'));
};

axios.interceptors.request.use((config) => {
    const member = getMember();
    if (member && config.url?.startsWith(API_BASE_URL)) {
        const path = config.url.slice(API_BASE_URL.length).split('?')[0];
        if (PATHS.some((allowed) => path === allowed || path.startsWith(`${allowed}/`))) config.headers['X-Member'] = member.id;
    }
    return config;
});

// A member who was removed: go back to the account's own records
axios.interceptors.response.use(undefined, (error) => {
    if (error.response?.data?.code === 'NOT_FAMILY') setMember(null);
    return Promise.reject(error);
});
