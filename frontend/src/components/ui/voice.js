// Helpers for voice typing (kept apart from the component)
export const getRecognition = () => (typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : undefined);
export const canListen = () => Boolean(getRecognition());

// Joins what was already typed with a new spoken piece
export const joinText = (current, spoken, max = 500) => {
    const piece = String(spoken || '').trim();
    if (!piece) return current;
    const base = String(current || '').trim();
    return `${base}${base ? ' ' : ''}${piece}`.slice(0, max);
};
