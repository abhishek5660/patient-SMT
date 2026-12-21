// Installing MedCare on the phone's home screen.
// The browser offers the install early, so it is caught here, before any screen is drawn.
let offer = null;
const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event;
    notify();
});
window.addEventListener('appinstalled', () => {
    offer = null;
    notify();
});

export const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const canInstall = () => Boolean(offer);

export const install = async () => {
    if (!offer) return false;
    const current = offer;
    offer = null;
    notify();
    current.prompt();
    const choice = await current.userChoice.catch(() => null);
    return choice?.outcome === 'accepted';
};

// Already opened from the home screen
export const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

// iPhones and iPads cannot be asked: the person has to use Safari's Share menu
export const needsShareHint = () => /iphone|ipad|ipod/i.test(window.navigator.userAgent) && !isInstalled();

export const registerWorker = () => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
};
