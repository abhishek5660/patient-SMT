import { useState, useEffect } from 'react';
import axios from 'axios';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { ArrowLeft, MailCheck, ShieldAlert } from 'lucide-react';
import AuthShell from '../components/ui/AuthShell';
import { useAuth } from '../context/AuthContext';
import API_BASE_URL from '../config';

// Opened from the invitation email: proves the address and sets the password
const AcceptInvite = () => {
    const { token } = useParams();
    const navigate = useNavigate();
    const { setUser } = useAuth();
    const [invite, setInvite] = useState(null);
    const [problem, setProblem] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        axios.get(`${API_BASE_URL}/api/auth/invitations/${token}`)
            .then((res) => setInvite(res.data.data))
            .catch((error) => setProblem(error.response?.data?.message || 'Could not check this invitation. Please try again.'));
    }, [token]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (password !== confirm) return toast.error('Passwords do not match');
        setSaving(true);
        try {
            await axios.post(`${API_BASE_URL}/api/auth/invitations/${token}/accept`, { password });
            // Any other account signed in on this browser is signed out first
            localStorage.removeItem('token');
            setUser(null);
            toast.success('Your admin account is ready. Please sign in.');
            navigate('/login');
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not accept the invitation');
        } finally {
            setSaving(false);
        }
    };

    return (
        <AuthShell>
            <div className="w-full max-w-md p-8 glass-card animate-slide-up shadow-2xl">
                <div className="text-center mb-8">
                    <h2 className="text-3xl font-extrabold bg-clip-text text-transparent bg-brand">
                        Admin Invitation
                    </h2>
                    <p className="text-gray-500 mt-2">Set your password to activate your account</p>
                </div>

                {problem && (
                    <div className="rounded-2xl border border-rose-100 bg-rose-50 p-6 text-center">
                        <ShieldAlert size={36} className="mx-auto text-rose-500" />
                        <p className="mt-3 text-sm font-medium text-rose-700">{problem}</p>
                    </div>
                )}

                {!problem && !invite && <p className="py-8 text-center text-sm font-semibold text-slate-400">Checking your invitation...</p>}

                {invite && (
                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
                            <MailCheck size={22} className="shrink-0 text-emerald-600" />
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-emerald-800">Email verified: {invite.name}</p>
                                <p className="truncate text-xs font-medium text-emerald-700">{invite.email}</p>
                            </div>
                        </div>
                        <input type="email" value={invite.email} autoComplete="username" readOnly hidden />
                        <div>
                            <label htmlFor="invite-password" className="block text-sm font-medium text-gray-700 mb-1">New Password</label>
                            <input
                                id="invite-password"
                                type="password"
                                autoComplete="new-password"
                                minLength={8}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="input-field"
                                placeholder="At least 8 characters, letters and numbers"
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="invite-confirm" className="block text-sm font-medium text-gray-700 mb-1">Confirm Password</label>
                            <input
                                id="invite-confirm"
                                type="password"
                                autoComplete="new-password"
                                minLength={8}
                                value={confirm}
                                onChange={(e) => setConfirm(e.target.value)}
                                className="input-field"
                                placeholder="Type the password again"
                                required
                            />
                        </div>
                        <button type="submit" disabled={saving} className="glass-button w-full py-3 shadow-lg shadow-primary/30">
                            {saving ? 'Activating...' : 'Activate Admin Account'}
                        </button>
                    </form>
                )}

                <p className="text-sm text-center mt-8">
                    <Link to="/login" className="inline-flex items-center gap-2 font-semibold text-primary hover:text-primary-dark transition-colors">
                        <ArrowLeft size={16} /> Back to Sign In
                    </Link>
                </p>
            </div>
        </AuthShell>
    );
};

export default AcceptInvite;
