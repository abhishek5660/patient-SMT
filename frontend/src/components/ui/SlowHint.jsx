import { useEffect, useState } from 'react';
import { useT } from '../../i18n/LanguageContext';

// Appears only if a wait runs long, which usually means the server was asleep
const SlowHint = ({ after = 4000 }) => {
    const { t } = useT();
    const [show, setShow] = useState(false);

    useEffect(() => {
        const id = setTimeout(() => setShow(true), after);
        return () => clearTimeout(id);
    }, [after]);

    if (!show) return null;

    return (
        <p className="text-center text-sm font-semibold text-slate-500" role="status">
            {t('Server is starting up. The first visit can take up to a minute.')}
        </p>
    );
};

export default SlowHint;
