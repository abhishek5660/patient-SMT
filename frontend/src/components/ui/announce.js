// Speaks token numbers aloud, using the voices already on the device
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

const voiceFor = (lang) => window.speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang));

// Hindi needs a Hindi voice on the device; without one it is spoken in English
export const hasHindiVoice = () => canSpeak() && Boolean(voiceFor('hi'));

const utterance = (text, lang) => {
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    const voice = voiceFor(lang);
    if (voice) speech.voice = voice;
    speech.rate = 0.85;
    return speech;
};

const say = (text, lang) => window.speechSynthesis.speak(utterance(text, lang));

// Reads lines one after another (long text in one go gets cut off by some browsers).
// `done` runs when it finishes or is stopped; starting again cancels the one before.
let reading = 0;
export const speakLines = (lines, lang, done) => {
    if (!canSpeak() || !lines.length) return false;
    window.speechSynthesis.cancel();
    reading += 1;
    const mine = reading;
    const finish = () => { if (mine === reading) done?.(); };
    lines.forEach((line, i) => {
        const speech = utterance(line, lang);
        if (i === lines.length - 1) { speech.onend = finish; speech.onerror = finish; }
        window.speechSynthesis.speak(speech);
    });
    return true;
};

// Voices load a moment after the page; `listener` runs when the list changes
export const onVoicesChange = (listener) => {
    if (!canSpeak()) return () => {};
    window.speechSynthesis.addEventListener('voiceschanged', listener);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', listener);
};

export const announceToken = (number, doctor, lang) => {
    if (!canSpeak()) return;
    const hindi = lang === 'hi' && hasHindiVoice();
    const text = hindi
        ? `टोकन नंबर ${number}, डॉक्टर ${doctor} के पास आइए।`
        : `Token number ${number}, please see Doctor ${doctor}.`;
    // Twice, for a noisy waiting room
    say(text, hindi ? 'hi' : 'en');
    say(text, hindi ? 'hi' : 'en');
};

export const announceReady = (lang) => {
    if (!canSpeak()) return;
    const hindi = lang === 'hi' && hasHindiVoice();
    say(hindi ? 'आवाज़ चालू है।' : 'Sound is on.', hindi ? 'hi' : 'en');
};

export const stopSpeaking = () => {
    reading += 1;
    if (canSpeak()) window.speechSynthesis.cancel();
};
