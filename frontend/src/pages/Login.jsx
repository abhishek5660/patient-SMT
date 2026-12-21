import { useState, useContext } from 'react';
import AuthContext from '../context/AuthContext';
import { Link } from 'react-router-dom';
import AuthShell from '../components/ui/AuthShell';
import SlowHint from '../components/ui/SlowHint';
import ServerWake from '../components/ui/ServerWake';
import InstallButton from '../components/ui/InstallButton';
import { useT } from '../i18n/LanguageContext';

const Login = () => {
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const { login } = useContext(AuthContext);
    const { t } = useT();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setBusy(true);
        await login(identifier.trim(), password);
        setBusy(false);
    };

    return (
        <AuthShell>
            <div className="w-full max-w-md p-8 glass-card animate-slide-up shadow-2xl">
                <div className="text-center mb-8">
                    <h2 className="text-3xl font-extrabold bg-clip-text text-transparent bg-brand">
                        {t('Welcome')}
                    </h2>
                    <p className="text-gray-500 mt-2">{t('Sign in to continue your journey')}</p>
                </div>

                <ServerWake />

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">{t('Email or Phone Number')}</label>
                        <input
                            type="text"
                            inputMode="email"
                            autoComplete="username"
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck="false"
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            className="input-field"
                            placeholder="john@example.com / 98765 43210"
                            required
                        />
                    </div>
                    <div>
                        <div className="flex justify-between items-center mb-1">
                            <label className="block text-sm font-medium text-gray-700">{t('Password')}</label>
                            <Link to="/forgot-password" className="text-xs text-primary hover:text-primary-dark">
                                {t('Forgot Password?')}
                            </Link>
                        </div>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="input-field"
                            placeholder="••••••••"
                            required
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={busy}
                        className="glass-button w-full py-3 shadow-lg shadow-primary/30 disabled:opacity-70"
                    >
                        {busy ? t('Signing in…') : t('Sign In')}
                    </button>
                    {busy && <SlowHint />}
                </form>

                <p className="text-sm text-center text-gray-600 mt-8">
                    {t("Don't have an account?")}{' '}
                    <Link to="/register" className="font-semibold text-primary hover:text-primary-dark transition-colors">
                        {t('Create Account')}
                    </Link>
                </p>

                <div className="mt-6 border-t border-slate-200 pt-5 text-center">
                    <Link to="/doctors" className="btn-outline inline-block w-full">
                        {t('Find a doctor or check your token')}
                    </Link>
                    <p className="mt-2 text-xs text-slate-500">{t('No sign-in needed')}</p>
                </div>

                <div className="mt-4"><InstallButton /></div>
            </div>
        </AuthShell>
    );
};

export default Login;
