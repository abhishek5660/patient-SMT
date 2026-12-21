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

// iPhones and iPads cannot be asked: the person has to use the Share menu.
// New iPads call themselves a Mac, so a Mac with a touch screen counts as an iPad.
export const isIOS = () => {
    const ua = window.navigator.userAgent;
    return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && window.navigator.maxTouchPoints > 1);
};

// Apps like WhatsApp, Instagram or Facebook open links in their own window, which has no "Add to Home Screen"
export const inAppBrowser = () => isIOS() && /FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|Twitter|LinkedInApp|GSA\/|MicroMessenger/i.test(window.navigator.userAgent);

export const needsShareHint = () => isIOS() && !isInstalled();

// The install button shows wherever installing can work: asked by the browser, or guided on an iPhone/iPad
export const canOfferInstall = () => !isInstalled() && (canInstall() || isIOS());

export const registerWorker = () => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
};
