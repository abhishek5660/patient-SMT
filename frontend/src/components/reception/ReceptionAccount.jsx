import { useState } from 'react';
import { KeyRound, History } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PasswordModal, SecurityLogModal } from '../admin/AccountModals';
import SignOutEverywhere from '../ui/SignOutEverywhere';

// A front-desk account: who you are, change your password, see recent sign-ins
const ReceptionAccount = () => {
    const { user } = useAuth();
    const [panel, setPanel] = useState(null);

    return (
        <div className="mx-auto max-w-2xl space-y-6">
            <h2 className="text-3xl font-semibold tracking-tight text-slate-800">My Account</h2>

            <div className="glass-card space-y-1 p-6">
                <p className="text-xl font-semibold text-slate-800">{user?.name}</p>
                <p className="text-sm text-slate-500">{user?.email}</p>
                <p className="pt-2 text-xs font-bold text-primary">Front desk staff</p>
            </div>

            <div className="glass-card space-y-4 p-6">
                <p className="text-sm font-medium text-slate-500">Your password is at least 8 characters, with letters and numbers. Changing it signs out every other device.</p>
                <div className="flex flex-wrap gap-3">
                    <button type="button" onClick={() => setPanel('password')} className="btn-primary flex items-center gap-2"><KeyRound size={16} /> Change password</button>
                    <button type="button" onClick={() => setPanel('log')} className="btn-outline flex items-center gap-2"><History size={16} /> Recent sign-ins</button>
                </div>
                <SignOutEverywhere />
            </div>

            <PasswordModal isOpen={panel === 'password'} onClose={() => setPanel(null)} onChanged={() => {}} />
            <SecurityLogModal isOpen={panel === 'log'} onClose={() => setPanel(null)} />
        </div>
    );
};

export default ReceptionAccount;
