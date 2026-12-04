import { useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { MailCheck, ArrowLeft } from 'lucide-react';
import AuthShell from '../components/ui/AuthShell';
import API_BASE_URL from '../config';

const MESSAGES = {
    email: 'If an account exists for this address, a reset link is on its way. Check your inbox and spam folder. The link expires in 15 minutes.',
    console: 'Email is not set up on this computer yet. If an account exists for this address, the reset link has been printed in the backend terminal. It expires in 15 minutes.',
    unavailable: 'Password reset email is not set up yet. Please contact your administrator.',
};

const ForgotPassword = () => {
    const [email, setEmail] = useState('');
    const [sending, setSending] = useState(false);
    const [delivery, setDelivery] = useState(null);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSending(true);
        try {
            const res = await axios.post(`${API_BASE_URL}/api/auth/forgot-password`, { email });
            setDelivery(res.data.delivery);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not send the request. Please try again.');
        } finally {
            setSending(false);
        }
    };

    return (
        <AuthShell>
            <div className="w-full max-w-md p-8 glass-card animate-slide-up shadow-2xl">
                <div className="text-center mb-8">
                    <h2 className="text-3xl font-extrabold bg-clip-text text-transparent bg-brand">
                        Forgot Password
                    </h2>
                    <p className="text-gray-500 mt-2">We will help you set a new one</p>
                </div>

                {delivery ? (
                    <div className="rounded-2xl border border-blue-100 bg-blue-50 p-6 text-center">
                        <MailCheck size={36} className="mx-auto text-primary" />
                        <p className="mt-3 text-sm font-medium leading-relaxed text-blue-800">{MESSAGES[delivery] || MESSAGES.email}</p>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div>
                            <label htmlFor="reset-email" className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                            <input
                                id="reset-email"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="input-field"
                                placeholder="john@example.com"
                                required
                            />
                        </div>
                        <button type="submit" disabled={sending} className="glass-button w-full py-3 shadow-lg shadow-primary/30">
                            {sending ? 'Sending...' : 'Send Reset Link'}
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

export default ForgotPassword;
