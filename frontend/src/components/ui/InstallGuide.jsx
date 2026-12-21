import { Share, SquarePlus, Compass, CheckCircle2 } from 'lucide-react';
import Modal from './Modal';
import { useT } from '../../i18n/LanguageContext';
import { inAppBrowser } from '../../pwa';

// Step by step for iPhone and iPad, where the browser cannot install the app by itself
const InstallGuide = ({ isOpen, onClose }) => {
    const { t } = useT();
    const inApp = isOpen && inAppBrowser();
    const steps = [
        ...(inApp ? [{ icon: Compass, text: t('This window cannot install apps. Open this page in Safari first (tap the browser icon or the three dots, then "Open in Safari").') }] : []),
        { icon: Share, text: t('Tap the Share button in Safari. It is at the bottom of an iPhone and at the top of an iPad.') },
        { icon: SquarePlus, text: t('Scroll down and tap "Add to Home Screen".') },
        { icon: CheckCircle2, text: t('Tap "Add". The MedCare icon now sits on your home screen and opens like an app.') },
    ];

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={t('Install MedCare on iPhone or iPad')} subtitle={t('Takes about 10 seconds')} icon={Share} width="max-w-md">
            <ol className="space-y-4">
                {steps.map(({ icon: Icon, text }, index) => (
                    <li key={text} className="flex items-start gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-slate-900 bg-white text-sm font-bold text-slate-900">{index + 1}</span>
                        <p className="min-w-0 flex-1 pt-1 text-sm font-semibold text-slate-700">{text}</p>
                        <Icon size={22} className="mt-1 shrink-0 text-primary" aria-hidden="true" />
                    </li>
                ))}
            </ol>
            <p className="mt-5 text-xs font-medium text-slate-500">{t('On an iPhone, installing needs iOS 16.4 or newer when you use Chrome, and works in Safari on older versions too.')}</p>
            <button type="button" onClick={onClose} className="btn-primary mt-5 w-full py-3">{t('Got it')}</button>
        </Modal>
    );
};

export default InstallGuide;
