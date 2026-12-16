import { LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useT } from '../../i18n/LanguageContext';

// The one Sign Out button used in every dashboard sidebar
const SignOutButton = ({ iconOnly = false, className = '' }) => {
    const { logout } = useAuth();
    const { t } = useT();
    const look = iconOnly
        ? 'p-2.5 text-red-500 hover:bg-red-50 hover:text-red-600'
        : 'px-4 py-2.5 bg-red-50 text-red-600 shadow-sm hover:bg-red-500 hover:text-white';

    return (
        <button
            type="button"
            onClick={logout}
            title={t('Sign Out')}
            aria-label={t('Sign Out')}
            className={`w-full flex flex-shrink-0 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all duration-300 ${look} ${className}`}
        >
            <LogOut size={iconOnly ? 20 : 16} className="flex-shrink-0" />
            {!iconOnly && <span>{t('Sign Out')}</span>}
        </button>
    );
};

export default SignOutButton;
