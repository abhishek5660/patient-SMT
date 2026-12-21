import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { useT } from '../../i18n/LanguageContext';
import { getRecognition } from './voice';

// Speak instead of typing. Uses the browser's own speech-to-text (Chrome, Edge and
// Android browsers have it), so nothing is installed and nothing is stored by MedCare.
// Chrome sends the voice to Google to turn it into text; the note below says so.

const LANGS = [
    { code: 'hi-IN', label: 'हिन्दी' },
    { code: 'en-IN', label: 'English' },
];

const FAIL = {
    'not-allowed': 'Allow the microphone to speak your symptoms',
    'service-not-allowed': 'Allow the microphone to speak your symptoms',
    'audio-capture': 'No microphone was found',
    'network': 'Voice typing needs an internet connection',
    'language-not-supported': 'This language is not supported for voice typing on this device',
};

const VoiceInput = ({ onText, disabled = false }) => {
    const { t, lang } = useT();
    const [speak, setSpeak] = useState(lang === 'hi' ? 'hi-IN' : 'en-IN');
    const [listening, setListening] = useState(false);
    const [heard, setHeard] = useState('');
    const [problem, setProblem] = useState('');
    const engine = useRef(null);
    const send = useRef(onText);
    const Recognition = getRecognition();
    useEffect(() => { send.current = onText; });

    const stop = useCallback(() => engine.current?.stop(), []);
    // Never leave the microphone on when the form closes
    useEffect(() => () => engine.current?.abort(), []);

    if (!Recognition) {
        return <p className="slot-note">{t('Voice typing works in Chrome, Edge and most Android browsers.')}</p>;
    }

    const start = () => {
        setProblem('');
        setHeard('');
        const rec = new Recognition();
        rec.lang = speak;
        rec.interimResults = true;
        rec.continuous = true;
        rec.maxAlternatives = 1;

        rec.onresult = (event) => {
            let interim = '';
            for (let i = event.resultIndex; i < event.results.length; i += 1) {
                const text = event.results[i][0].transcript;
                if (event.results[i].isFinal) send.current?.(text);
                else interim += text;
            }
            setHeard(interim);
        };
        rec.onerror = (event) => {
            if (event.error === 'aborted') return;
            setProblem(FAIL[event.error] ? t(FAIL[event.error]) : t('Could not hear you. Please try again.'));
        };
        rec.onend = () => {
            setListening(false);
            setHeard('');
            engine.current = null;
        };

        try {
            rec.start();
            engine.current = rec;
            setListening(true);
        } catch {
            setProblem(t('Could not hear you. Please try again.'));
        }
    };

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={listening ? stop : start}
                    disabled={disabled}
                    aria-pressed={listening}
                    className={`${listening ? 'btn-primary' : 'btn-outline'} flex items-center gap-2 !px-3 !py-2 text-sm`}
                >
                    {listening ? <><Square size={14} /> {t('Stop')}</> : <><Mic size={16} /> {t('Speak')}</>}
                </button>
                <div className="lang-switch" role="group" aria-label={t('Language you speak')}>
                    {LANGS.map(({ code, label }) => (
                        <button key={code} type="button" lang={code.slice(0, 2)} aria-pressed={speak === code}
                            disabled={listening} onClick={() => setSpeak(code)}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>
            {listening && (
                <p className="slot-note" role="status" aria-live="polite">
                    {t('Listening… speak now.')} {heard && <em className="not-italic font-semibold">“{heard}”</em>}
                </p>
            )}
            {problem && <p className="text-sm font-semibold text-red-600" role="alert">{problem}</p>}
            <p className="text-[11px] text-slate-400">
                {t('Your browser turns your voice into text. Chrome may send it to Google for this. Please check the words before you send.')}
            </p>
        </div>
    );
};

export default VoiceInput;
