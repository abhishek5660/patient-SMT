import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useT } from '../i18n/LanguageContext';

// Shown for any address that does not exist
const NotFound = () => {
    const { t } = useT();
    const { user } = useAuth();
    const home = user?.role ? `/${user.role}-dashboard` : '/login';

    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
            <div className="glass-card max-w-md space-y-4 p-8 text-center">
                <p className="text-6xl font-semibold tabular-nums text-primary">404</p>
                <h1 className="text-2xl font-semibold text-slate-800">{t('Page not found')}</h1>
                <p className="text-slate-600">{t('This page does not exist or has moved. Check the address, or go back to the start.')}</p>
                <Link to={home} className="btn-primary inline-block">{user?.role ? t('Go to my dashboard') : t('Go to sign in')}</Link>
            </div>
        </main>
    );
};

export default NotFound;
