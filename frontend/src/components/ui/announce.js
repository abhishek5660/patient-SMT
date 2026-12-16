// Speaks token numbers aloud, using the voices already on the device
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

const voiceFor = (lang) => window.speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang));

// Hindi needs a Hindi voice on the device; without one it is spoken in English
export const hasHindiVoice = () => canSpeak() && Boolean(voiceFor('hi'));

const say = (text, lang) => {
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    const voice = voiceFor(lang);
    if (voice) speech.voice = voice;
    speech.rate = 0.85;
    window.speechSynthesis.speak(speech);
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
    if (canSpeak()) window.speechSynthesis.cancel();
};
