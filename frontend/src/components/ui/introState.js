// Opening animation rules
export const INTRO_KEY = 'introSeen';
export const SHOW_MS = 3100;

// Screens that must open instantly: emergency QR, waiting-room display, prescription check
const SKIP = ['/emergency', '/display', '/verify'];

export const shouldShowIntro = () => {
    try {
        if (sessionStorage.getItem(INTRO_KEY)) return false;
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
        if (SKIP.some((p) => window.location.pathname.startsWith(p))) return false;
        return true;
    } catch {
        return false;
    }
};

