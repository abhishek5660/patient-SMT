import { Link, useLocation } from 'react-router-dom';
import { Activity } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useT, LanguageSwitch } from '../../i18n/LanguageContext';

export const PublicLinks = () => {
    const { t } = useT();
    const { pathname } = useLocation();
    return (
        <nav className="flex flex-wrap gap-2">
            {[['/doctors', 'Find a doctor'], ['/health', 'Health camps'], ['/map', 'Map']].map(([to, label]) => (
                <Link key={to} to={to} aria-current={pathname === to ? 'page' : undefined}
                    className={`border-2 border-slate-900 px-3 py-2 text-sm font-bold ${pathname === to ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}`}>
                    {t(label)}
                </Link>
            ))}
        </nav>
    );
};

// Header and page width for screens that need no sign-in
const PublicShell = ({ children }) => {
    const { t } = useT();
    const { user } = useAuth();
    const home = user ? `/${user.role}-dashboard` : '/login';

    return (
        <div className="min-h-dvh bg-bg-main">
            <header className="flex items-center justify-between gap-3 border-b-2 border-slate-900 bg-white px-4 py-3">
                <Link to={home} className="flex items-center gap-2 font-bold text-slate-900">
                    <span className="flex h-9 w-9 items-center justify-center bg-brand text-slate-900"><Activity size={20} /></span>
                    MedCare
                </Link>
                <div className="flex items-center gap-2">
                    <LanguageSwitch />
                    <Link to={home} className="btn-outline !px-3 !py-1.5 text-sm">{user ? t('My dashboard') : t('Sign In')}</Link>
                </div>
            </header>
            <main className="mx-auto max-w-3xl space-y-6 p-4 pb-12 sm:p-6">{children}</main>
        </div>
    );
};

export default PublicShell;
