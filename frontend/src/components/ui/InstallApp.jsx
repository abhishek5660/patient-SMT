import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useT } from '../../i18n/LanguageContext';
import { canInstall, install, isInstalled, needsShareHint, subscribe } from '../../pwa';
import InstallGuide from './InstallGuide';

const KEY = 'installHiddenUntil';
const HIDE_DAYS = 30;

// "Put MedCare on your home screen": shown only where it can work, and never twice in a month after it is closed
const InstallApp = () => {
    const { t } = useT();
    const [, refresh] = useState(0);
    const [guide, setGuide] = useState(false);
    const [hidden, setHidden] = useState(() => Number(localStorage.getItem(KEY) || 0) > Date.now());

    useEffect(() => subscribe(() => refresh((n) => n + 1)), []);

    if (hidden || isInstalled()) return null;
    const ready = canInstall();
    const hint = !ready && needsShareHint();
    if (!ready && !hint) return null;

    const close = () => {
        localStorage.setItem(KEY, String(Date.now() + HIDE_DAYS * 24 * 60 * 60 * 1000));
        setHidden(true);
    };

    return (
        <div className="mb-5 flex flex-wrap items-center gap-3 border-2 border-slate-900 bg-white px-4 py-3" role="region" aria-label={t('Install the app')}>
            <Download size={20} className="shrink-0 text-slate-800" />
            <p className="min-w-0 flex-1 text-sm font-bold text-slate-800">
                {ready
                    ? t('Install MedCare on your phone for quick access, like an app.')
                    : <>{t('To install MedCare, tap')} <Share size={14} className="inline align-text-bottom" /> {t('then "Add to Home Screen".')}</>}
            </p>
            {ready && <button type="button" onClick={install} className="btn-primary">{t('Install')}</button>}
            {hint && <button type="button" onClick={() => setGuide(true)} className="btn-primary">{t('Show me how')}</button>}
            <button type="button" onClick={close} aria-label={t('Close')} className="p-2 text-slate-500 hover:text-slate-900"><X size={18} /></button>
            <InstallGuide isOpen={guide} onClose={() => setGuide(false)} />
        </div>
    );
};

export default InstallApp;
