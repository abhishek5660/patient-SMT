import { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Lock, Bell, ShieldCheck, LogIn, ShieldAlert, KeyRound, Mail } from 'lucide-react';
import Modal from '../ui/Modal';
import API_BASE_URL from '../../config';

const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });

const Empty = ({ children }) => <p className="py-10 text-center text-sm font-semibold text-slate-400">{children}</p>;

// ---------- Security & Password ----------
const BLANK = { currentPassword: '', newPassword: '', confirmPassword: '' };

export const PasswordModal = ({ isOpen, onClose, onChanged }) => {
    const [form, setForm] = useState(BLANK);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (isOpen) setForm(BLANK);
    }, [isOpen]);

    const submit = async (e) => {
        e.preventDefault();
        if (form.newPassword !== form.confirmPassword) return toast.error('New passwords do not match');
        setSaving(true);
        try {
            const res = await axios.put(`${API_BASE_URL}/api/auth/change-password`, form, auth());
            localStorage.setItem('token', res.data.token);
            toast.success('Password changed successfully');
            onChanged(res.data.passwordChangedAt);
            onClose();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not change the password');
        } finally {
            setSaving(false);
        }
    };

    const fields = [
        { key: 'currentPassword', label: 'Current Password', complete: 'current-password' },
        { key: 'newPassword', label: 'New Password', complete: 'new-password' },
        { key: 'confirmPassword', label: 'Confirm New Password', complete: 'new-password' },
    ];

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Security & Password" subtitle="At least 8 characters, with letters and numbers" icon={Lock} width="max-w-md">
            <form onSubmit={submit} className="space-y-4">
                {fields.map((field) => (
                    <label key={field.key} className="block">
                        <span className="mb-1.5 block pl-1 text-xs font-semibold text-slate-500">{field.label}</span>
                        <input
                            type="password"
                            required
                            minLength={field.key === 'currentPassword' ? undefined : 8}
                            autoComplete={field.complete}
                            value={form[field.key]}
                            onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                            className="input-field bg-white"
                        />
                    </label>
                ))}
                <button type="submit" disabled={saving} className="btn-primary w-full py-3.5">
                    {saving ? 'Updating...' : 'Update Password'}
                </button>
            </form>
        </Modal>
    );
};

// ---------- Security Log ----------
const EVENTS = {
    login: { label: 'Signed in', icon: LogIn, style: 'bg-emerald-50 text-emerald-600' },
    login_failed: { label: 'Failed sign-in attempt', icon: ShieldAlert, style: 'bg-rose-50 text-rose-600' },
    password_changed: { label: 'Password changed', icon: KeyRound, style: 'bg-blue-50 text-blue-600' },
    reset_requested: { label: 'Password reset requested', icon: Mail, style: 'bg-amber-50 text-amber-600' },
    password_reset: { label: 'Password reset by link', icon: KeyRound, style: 'bg-blue-50 text-blue-600' },
    admin_invited: { label: 'Sent an admin invitation', icon: Mail, style: 'bg-blue-50 text-blue-600' },
    admin_activated: { label: 'Admin account activated', icon: ShieldCheck, style: 'bg-emerald-50 text-emerald-600' },
    signed_out_everywhere: { label: 'Signed out of all devices', icon: LogIn, style: 'bg-amber-50 text-amber-600' },
    account_created: { label: 'Account created by an admin', icon: ShieldCheck, style: 'bg-emerald-50 text-emerald-600' },
};

const describeDevice = (agent = '') => {
    const browser = /Edg\//.test(agent) ? 'Edge' : /OPR\//.test(agent) ? 'Opera' : /Firefox\//.test(agent) ? 'Firefox'
        : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : 'Unknown browser';
    const system = /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iOS' : /Windows/.test(agent) ? 'Windows'
        : /Mac OS/.test(agent) ? 'macOS' : /Linux/.test(agent) ? 'Linux' : 'unknown device';
    return `${browser} on ${system}`;
};

export const SecurityLogModal = ({ isOpen, onClose }) => {
    const [entries, setEntries] = useState([]);
    const [state, setState] = useState('loading');

    useEffect(() => {
        if (!isOpen) return;
        setState('loading');
        axios.get(`${API_BASE_URL}/api/auth/security-log`, auth())
            .then((res) => {
                setEntries(res.data.data || []);
                setState('ready');
            })
            .catch(() => setState('error'));
    }, [isOpen]);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Security Log" subtitle="Recent activity on your account" icon={ShieldCheck}>
            {state === 'loading' && <Empty>Loading activity...</Empty>}
            {state === 'error' && <Empty>Could not load the security log.</Empty>}
            {state === 'ready' && entries.length === 0 && <Empty>No activity recorded yet. New sign-ins will appear here.</Empty>}
            {state === 'ready' && entries.length > 0 && (
                <ul className="space-y-3">
                    {entries.map((entry, i) => {
                        const info = EVENTS[entry.event] || { label: entry.event, icon: ShieldCheck, style: 'bg-slate-100 text-slate-600' };
                        return (
                            <li key={`${entry.at}-${i}`} className="flex items-center gap-4 rounded-2xl border border-slate-100 p-4">
                                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${info.style}`}>
                                    <info.icon size={20} />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-slate-800">{info.label}</p>
                                    <p className="mt-0.5 truncate text-xs font-medium text-slate-400">{describeDevice(entry.device)} • {entry.ip}</p>
                                </div>
                                <p className="shrink-0 text-right text-xs font-semibold text-slate-500">{new Date(entry.at).toLocaleString()}</p>
                            </li>
                        );
                    })}
                </ul>
            )}
        </Modal>
    );
};

// ---------- System Notifications ----------
export const NotificationsModal = ({ isOpen, onClose }) => {
    const [items, setItems] = useState([]);
    const [state, setState] = useState('loading');

    const load = () => axios.get(`${API_BASE_URL}/api/notifications`, auth())
        .then((res) => {
            setItems(res.data || []);
            setState('ready');
        })
        .catch(() => setState('error'));

    useEffect(() => {
        if (!isOpen) return;
        setState('loading');
        load();
    }, [isOpen]);

    const mark = async (path) => {
        try {
            await axios.put(`${API_BASE_URL}/api/notifications/${path}`, {}, auth());
            await load();
        } catch (error) {
            toast.error('Could not update the notification');
        }
    };

    const unread = items.filter((n) => !n.isRead).length;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="System Notifications" subtitle={`${unread} unread`} icon={Bell}>
            {state === 'loading' && <Empty>Loading notifications...</Empty>}
            {state === 'error' && <Empty>Could not load notifications.</Empty>}
            {state === 'ready' && items.length === 0 && <Empty>No notifications yet.</Empty>}
            {state === 'ready' && items.length > 0 && (
                <div className="space-y-3">
                    {unread > 0 && (
                        <div className="flex justify-end">
                            <button type="button" onClick={() => mark('read-all')} className="text-xs font-bold text-primary hover:text-primary-dark">
                                Mark all as read
                            </button>
                        </div>
                    )}
                    {items.map((n) => (
                        <div key={n._id} className={`flex items-start justify-between gap-4 rounded-2xl border p-4 ${n.isRead ? 'border-transparent bg-slate-50 opacity-70' : 'border-slate-100 bg-white shadow-sm'}`}>
                            <div>
                                <p className="text-sm font-semibold text-slate-800">{n.title}</p>
                                <p className="mt-1 text-xs leading-relaxed text-slate-500">{n.message}</p>
                                <p className="mt-2 text-[10px] font-bold text-slate-400">{new Date(n.createdAt).toLocaleString()}</p>
                            </div>
                            {!n.isRead && (
                                <button type="button" onClick={() => mark(`${n._id}/read`)} className="shrink-0 rounded-lg bg-blue-50 px-3 py-1.5 text-[11px] font-bold text-primary hover:bg-blue-100">
                                    Mark read
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </Modal>
    );
};
