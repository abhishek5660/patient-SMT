import { useState, useContext } from 'react';
import AuthContext from '../context/AuthContext';
import { Link } from 'react-router-dom';
import AuthShell from '../components/ui/AuthShell';
import SlowHint from '../components/ui/SlowHint';
import ServerWake from '../components/ui/ServerWake';
import InstallButton from '../components/ui/InstallButton';
import { useT } from '../i18n/LanguageContext';

const Register = () => {
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        role: 'patient',
        gender: 'Male',
        phone: ''
    });
    const [busy, setBusy] = useState(false);
    const { register } = useContext(AuthContext);
    const { t } = useT();
    const { name, email, password, role, gender, phone } = formData;

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setBusy(true);
        await register(formData);
        setBusy(false);
    };

    return (
        <AuthShell>
            <div className="w-full max-w-lg p-8 glass-card animate-slide-up shadow-2xl">
                <div className="text-center mb-8">
                    <h2 className="text-3xl font-extrabold bg-clip-text text-transparent bg-brand">
                        {t('Create Account')}
                    </h2>
                    <p className="text-gray-500 mt-2">{t('Join MedCare for better health management')}</p>
                </div>

                <ServerWake />

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">{t('Full Name')}</label>
                                <input
                                    type="text"
                                    name="name"
                                    value={name}
                                    onChange={handleChange}
                                    className="input-field"
                                    placeholder="John Doe"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">{t('Phone')}</label>
                                <input
                                    type="tel"
                                    name="phone"
                                    value={phone}
                                    onChange={handleChange}
                                    className="input-field"
                                    placeholder="98765 43210"
                                    autoComplete="tel"
                                    required={!email.trim()}
                                />
                            </div>
                        </div>
                        <p className="-mt-2 text-xs text-slate-500">{t('We send token and appointment alerts to this number.')}</p>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('Email Address')}</label>
                            <input
                                type="email"
                                name="email"
                                value={email}
                                onChange={handleChange}
                                className="input-field"
                                placeholder="john@example.com"
                                autoComplete="email"
                                required={!phone.trim()}
                            />
                            <p className="mt-1 text-xs text-slate-500">{t('Give an email or a phone number. You can sign in with either.')}</p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('Password')}</label>
                            <input
                                type="password"
                                name="password"
                                value={password}
                                onChange={handleChange}
                                className="input-field"
                                placeholder="••••••••"
                                minLength="6"
                                required
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">{t('Role')}</label>
                                <select
                                    name="role"
                                    value={role}
                                    onChange={handleChange}
                                    className="input-field"
                                >
                                    <option value="patient">{t('Patient')}</option>
                                    <option value="doctor">{t('Doctor')}</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">{t('Gender')}</label>
                                <select
                                    name="gender"
                                    value={gender}
                                    onChange={handleChange}
                                    className="input-field"
                                >
                                    <option value="Male">{t('Male')}</option>
                                    <option value="Female">{t('Female')}</option>
                                    <option value="Other">{t('Other')}</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={busy}
                        className="glass-button w-full py-3 mt-6 shadow-lg shadow-primary/30 disabled:opacity-70"
                    >
                        {busy ? t('Creating account…') : t('Register')}
                    </button>
                    {busy && <SlowHint />}
                </form>

                <p className="text-sm text-center text-gray-600 mt-6">
                    {t('Already have an account?')}{' '}
                    <Link to="/login" className="font-semibold text-primary hover:text-primary-dark transition-colors">
                        {t('Sign In')}
                    </Link>
                </p>

                <div className="mt-5"><InstallButton /></div>
            </div>
        </AuthShell>
    );
};

export default Register;
