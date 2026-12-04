import { useState } from 'react';
import axios from 'axios';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { ArrowLeft } from 'lucide-react';
import AuthShell from '../components/ui/AuthShell';
import API_BASE_URL from '../config';

const ResetPassword = () => {
    const { token } = useParams();
    const navigate = useNavigate();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (password !== confirm) return toast.error('Passwords do not match');
        setSaving(true);
        try {
            await axios.put(`${API_BASE_URL}/api/auth/reset-password/${token}`, { password });
            toast.success('Password updated. Please sign in.');
            navigate('/login');
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not reset the password');
        } finally {
            setSaving(false);
        }
    };

    return (
        <AuthShell>
            <div className="w-full max-w-md p-8 glass-card animate-slide-up shadow-2xl">
                <div className="text-center mb-8">
                    <h2 className="text-3xl font-extrabold bg-clip-text text-transparent bg-brand">
                        New Password
                    </h2>
                    <p className="text-gray-500 mt-2">At least 6 characters. Admins need 8, with letters and numbers.</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                        <label htmlFor="new-password" className="block text-sm font-medium text-gray-700 mb-1">New Password</label>
                        <input
                            id="new-password"
                            type="password"
                            autoComplete="new-password"
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="input-field"
                            placeholder="••••••••"
                            required
                        />
                    </div>
                    <div>
                        <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-700 mb-1">Confirm Password</label>
                        <input
                            id="confirm-password"
                            type="password"
                            autoComplete="new-password"
                            minLength={6}
                            value={confirm}
                            onChange={(e) => setConfirm(e.target.value)}
                            className="input-field"
                            placeholder="••••••••"
                            required
                        />
                    </div>
                    <button type="submit" disabled={saving} className="glass-button w-full py-3 shadow-lg shadow-primary/30">
                        {saving ? 'Saving...' : 'Set New Password'}
                    </button>
                </form>

                <p className="text-sm text-center mt-8">
                    <Link to="/login" className="inline-flex items-center gap-2 font-semibold text-primary hover:text-primary-dark transition-colors">
                        <ArrowLeft size={16} /> Back to Sign In
                    </Link>
                </p>
            </div>
        </AuthShell>
    );
};

export default ResetPassword;
