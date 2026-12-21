import { useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { LogOut } from 'lucide-react';
import API_BASE_URL from '../../config';
import { useT } from '../../i18n/LanguageContext';

// Ends every login of this account on all phones and computers; this device stays signed in
const SignOutEverywhere = () => {
    const { t } = useT();
    const [busy, setBusy] = useState(false);

    const run = async () => {
        if (!window.confirm(t('Sign out of all other devices? You will stay signed in here.'))) return;
        setBusy(true);
        try {
            const res = await axios.post(`${API_BASE_URL}/api/auth/logout-all`, {}, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
            if (res.data?.token) localStorage.setItem('token', res.data.token);
            toast.success(t('Signed out of all other devices'));
        } catch (error) {
            toast.error(error.response?.data?.message ? t(error.response.data.message) : t('Operation failed'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-2 border border-slate-200 bg-white p-4">
            <p className="text-sm font-semibold text-slate-800">{t('Lost a phone or used a shared computer?')}</p>
            <button type="button" onClick={run} disabled={busy} className="btn-outline flex items-center gap-2 !px-3 !py-2 text-sm">
                <LogOut size={16} /> {t('Sign out of all devices')}
            </button>
        </div>
    );
};

export default SignOutEverywhere;
