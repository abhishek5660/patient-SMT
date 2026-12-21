import { useEffect, useState } from 'react';
import { serverState } from '../../config';
import { useT } from '../../i18n/LanguageContext';

// Tells people when the free server is still waking up, instead of leaving them guessing.
// Shows nothing if the server answers quickly.
const ServerWake = () => {
    const { t } = useT();
    const [ready, setReady] = useState(serverState.ready);
    const [slow, setSlow] = useState(false);
    const [seconds, setSeconds] = useState(0);

    useEffect(() => {
        if (ready) return undefined;
        const listener = (value) => setReady(value);
        serverState.listeners.add(listener);
        const started = Date.now();
        const timer = setInterval(() => {
            const waited = Math.round((Date.now() - started) / 1000);
            setSeconds(waited);
            if (waited >= 3) setSlow(true);
        }, 1000);
        return () => {
            serverState.listeners.delete(listener);
            clearInterval(timer);
        };
    }, [ready]);

    if (ready || !slow) return null;

    return (
        <div className="mb-5 border-2 border-charleston bg-white p-3 text-sm" role="status" aria-live="polite">
            <p className="flex items-center gap-2 font-bold text-slate-800">
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden="true" />
                {t('Waking up the server…')} {seconds}s
            </p>
            <p className="mt-1 text-xs text-slate-500">{t('This takes up to a minute after a quiet spell. You can sign in as soon as this message goes away.')}</p>
        </div>
    );
};

export default ServerWake;
