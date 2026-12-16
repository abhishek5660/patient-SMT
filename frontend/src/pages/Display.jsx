// Waiting room screen: which token each doctor is seeing now. Numbers only.
import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Maximize, Volume2, VolumeX } from 'lucide-react';
import { announceReady, announceToken, canSpeak, hasHindiVoice, stopSpeaking } from '../components/ui/announce';
import API_BASE_URL from '../config';
import { useT, uiLocale, LanguageSwitch } from '../i18n/LanguageContext';

const REFRESH_MS = 8000;

const Display = () => {
    const { t, lang } = useT();
    const [sound, setSound] = useState(false);
    // The token last seen for each doctor, to know when a new one is called
    const seen = useRef(null);
    const [rows, setRows] = useState(null);
    const [offline, setOffline] = useState(false);
    const [now, setNow] = useState(() => new Date());

    const load = useCallback(() => {
        setNow(new Date());
        axios.get(`${API_BASE_URL}/api/public/display`)
            .then(({ data }) => { setRows(data.data); setOffline(false); })
            .catch(() => setOffline(true));
    }, []);

    useEffect(() => {
        if (!rows) return;
        const before = seen.current;
        seen.current = new Map(rows.map((row) => [row.id, row.nowServing]));
        if (!sound || !before) return;
        rows.filter((row) => row.nowServing && before.get(row.id) !== row.nowServing)
            .forEach((row) => announceToken(Number(row.nowServing), row.name, lang));
    }, [rows, sound, lang]);

    // Browsers allow sound only after a tap
    const toggleSound = () => {
        if (sound) stopSpeaking();
        else announceReady(lang);
        setSound(!sound);
    };

    useEffect(() => {
        load();
        const timer = setInterval(load, REFRESH_MS);
        return () => clearInterval(timer);
    }, [load]);

    return (
        <div className="min-h-dvh bg-slate-900 p-4 text-white sm:p-8">
            <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold sm:text-4xl">{t('Now serving')}</h1>
                    <p className="text-sm font-semibold opacity-70">{now.toLocaleString(uiLocale(), { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}</p>
                </div>
                <div className="flex items-center gap-3">
                    <LanguageSwitch />
                    {canSpeak() && (
                        <button type="button" onClick={toggleSound} aria-pressed={sound} className={`flex items-center gap-2 border-2 border-white px-3 py-2 text-sm font-bold ${sound ? 'bg-white text-slate-900' : ''}`}>
                            {sound ? <Volume2 size={16} /> : <VolumeX size={16} />} {sound ? t('Sound on') : t('Sound off')}
                        </button>
                    )}
                    <button type="button" onClick={() => document.documentElement.requestFullscreen?.()} className="flex items-center gap-2 border-2 border-white px-3 py-2 text-sm font-bold">
                        <Maximize size={16} /> {t('Full screen')}
                    </button>
                </div>
            </header>

            {sound && lang === 'hi' && !hasHindiVoice() && <p className="mb-4 text-sm font-semibold text-amber-400">{t('This device has no Hindi voice, so numbers are spoken in English.')}</p>}
            {offline && <p className="mb-4 text-sm font-semibold text-red-400">{t('Connection problem. Showing the last known status.')}</p>}
            {!rows && !offline && <p className="animate-pulse text-xl">{t('Please wait...')}</p>}
            {rows?.length === 0 && <p className="text-2xl font-semibold opacity-80">{t('No queue right now')}</p>}

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-live="polite">
                {rows?.map((row) => (
                    <section key={row.id} className="border-2 border-white/20 bg-white/5 p-5 text-center">
                        <p className="text-xl font-semibold sm:text-2xl">Dr. {row.name}</p>
                        <p className="text-sm font-semibold opacity-60">{row.specialization}</p>
                        <p key={row.nowServing} className="my-3 animate-fade-in text-[clamp(4rem,14vw,9rem)] font-bold leading-none tabular-nums text-blue-500">
                            {row.nowServing || '—'}
                        </p>
                        {row.paused && <p className="mb-2 text-sm font-bold text-amber-400">{t('Queue paused for a short while')}</p>}
                        <p className="text-sm font-bold opacity-70">{t('Next')}</p>
                        <p className="text-2xl font-semibold tabular-nums">{row.next.join(' · ') || '—'}</p>
                        <p className="mt-2 text-sm font-semibold opacity-60">{t('{n} waiting today', { n: row.waiting })}</p>
                    </section>
                ))}
            </div>
        </div>
    );
};

export default Display;
