import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { UserPlus, ShieldCheck, Clock, Send, Trash2 } from 'lucide-react';
import API_BASE_URL from '../../config';

const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const BLANK = { name: '', email: '', currentPassword: '' };

// Lets an admin see who has admin access and invite more admins by email
const AdminAccess = () => {
    const [data, setData] = useState({ admins: [], invitations: [] });
    const [form, setForm] = useState(BLANK);
    const [sending, setSending] = useState(false);

    const load = useCallback(async () => {
        try {
            const res = await axios.get(`${API_BASE_URL}/api/admin/admins`, auth());
            setData(res.data.data);
        } catch (error) {
            console.error(error);
            toast.error('Could not load the admin list');
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

    const invite = async (e) => {
        e.preventDefault();
        setSending(true);
        try {
            const res = await axios.post(`${API_BASE_URL}/api/admin/invitations`, form, auth());
            toast.success(res.data.delivery === 'email'
                ? `Invitation emailed to ${form.email}`
                : 'Invitation created. Email is not set up, so the link is printed in the backend terminal.');
            setForm(BLANK);
            load();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not send the invitation');
        } finally {
            setSending(false);
        }
    };

    const revoke = async (id) => {
        try {
            await axios.delete(`${API_BASE_URL}/api/admin/invitations/${id}`, auth());
            toast.info('Invitation cancelled');
            load();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not cancel the invitation');
        }
    };

    return (
        <div className="glass-card p-8">
            <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600">
                    <UserPlus size={20} />
                </div>
                <div>
                    <h4 className="text-lg font-semibold text-slate-800 tracking-tight">Admin Access</h4>
                    <p className="text-xs font-medium text-slate-500">New admins verify their email and choose their own password.</p>
                </div>
            </div>

            <form onSubmit={invite} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input name="name" value={form.name} onChange={change} required maxLength={80} placeholder="New admin's name" aria-label="New admin's name" className="input-field bg-white" />
                <input name="email" type="email" value={form.email} onChange={change} required placeholder="New admin's email" aria-label="New admin's email" autoComplete="off" className="input-field bg-white" />
                <input name="currentPassword" type="password" value={form.currentPassword} onChange={change} required placeholder="Your password (to confirm)" aria-label="Your password" autoComplete="current-password" className="input-field bg-white" />
                <button type="submit" disabled={sending} className="btn-primary flex items-center justify-center gap-2">
                    <Send size={16} /> {sending ? 'Sending...' : 'Send Invitation'}
                </button>
            </form>

            <ul className="mt-6 space-y-3">
                {data.admins.map((admin) => (
                    <li key={admin._id} className="flex items-center gap-3 rounded-2xl border border-slate-100 p-4">
                        <ShieldCheck size={20} className="shrink-0 text-emerald-500" />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-800">{admin.name}</p>
                            <p className="truncate text-xs font-medium text-slate-400">{admin.email}</p>
                        </div>
                        <span className="badge badge-success">Active</span>
                    </li>
                ))}
                {data.invitations.map((item) => {
                    const expired = new Date(item.expiresAt) < new Date();
                    return (
                        <li key={item._id} className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-200 p-4">
                            <Clock size={20} className="shrink-0 text-amber-500" />
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-slate-800">{item.name}</p>
                                <p className="truncate text-xs font-medium text-slate-400">{item.email} • invited by {item.invitedBy?.name || 'an admin'}</p>
                            </div>
                            <span className={`badge ${expired ? 'badge-neutral' : 'badge-warning'}`}>{expired ? 'Expired' : 'Pending'}</span>
                            <button type="button" onClick={() => revoke(item._id)} title="Cancel invitation" aria-label="Cancel invitation" className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-500">
                                <Trash2 size={16} />
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};

export default AdminAccess;
