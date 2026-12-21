import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useT } from '../../i18n/LanguageContext';
import { canInstall, canOfferInstall, install, subscribe } from '../../pwa';
import InstallGuide from './InstallGuide';

// "Install app" button for the sign-in, sign-up and public pages. Hidden once the app is installed.
const InstallButton = ({ className = '' }) => {
    const { t } = useT();
    const [, refresh] = useState(0);
    const [guide, setGuide] = useState(false);

    useEffect(() => subscribe(() => refresh((n) => n + 1)), []);

    if (!canOfferInstall()) return null;

    return (
        <>
            <button type="button" onClick={() => (canInstall() ? install() : setGuide(true))} className={`btn-outline flex w-full items-center justify-center gap-2 ${className}`}>
                <Download size={16} /> {t('Install the app')}
            </button>
            <InstallGuide isOpen={guide} onClose={() => setGuide(false)} />
        </>
    );
};

export default InstallButton;
