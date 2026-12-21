import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { UserCog, Plus, Edit2, Trash2, Phone, Mail } from 'lucide-react';
import API_BASE_URL from '../../config';
import Modal from '../ui/Modal';

const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const BLANK = { name: '', email: '', phone: '', password: '' };

// Front-desk staff accounts. Only admins reach this page, and only admins can create these accounts.
const ManageReception = () => {
    const [staff, setStaff] = useState(null);
    const [editing, setEditing] = useState(null); // null, 'new' or a staff member
    const [form, setForm] = useState(BLANK);
    const [saving, setSaving] = useState(false);

    const load = useCallback(async () => {
        try {
            const { data } = await axios.get(`${API_BASE_URL}/api/admin/receptionists`, auth());
            setStaff(data.data);
        } catch (error) {
            setStaff([]);
            toast.error(error.response?.data?.message || 'Could not load the staff list');
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const open = (member) => {
        setEditing(member || 'new');
        setForm(member ? { name: member.name, email: member.email, phone: member.phone || '', password: '' } : BLANK);
    };

    const save = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            if (editing === 'new') {
                await axios.post(`${API_BASE_URL}/api/admin/receptionists`, form, auth());
                toast.success('Reception account created');
            } else {
                const body = { name: form.name, email: form.email, phone: form.phone };
                if (form.password) body.password = form.password;
                await axios.put(`${API_BASE_URL}/api/admin/receptionists/${editing._id}`, body, auth());
                toast.success(form.password ? 'Saved. They must sign in again with the new password.' : 'Saved');
            }
            setEditing(null);
            load();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not save');
        } finally {
            setSaving(false);
        }
    };

    const remove = async (member) => {
        if (!window.confirm(`Remove ${member.name}? They will no longer be able to sign in.`)) return;
        try {
            await axios.delete(`${API_BASE_URL}/api/admin/users/${member._id}`, auth());
            toast.success('Account removed');
            load();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not remove the account');
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h2 className="text-3xl font-semibold tracking-tight text-slate-800">Reception Staff</h2>
                    <p className="mt-1 max-w-2xl text-sm font-medium text-slate-500">
                        Front-desk staff sign in at the same page as everyone else. They can run the token queue and give walk-in tokens. They cannot see prescriptions, reports, health readings, payments or settings. Only you can create these accounts.
                    </p>
                </div>
                <button type="button" onClick={() => open(null)} className="glass-button flex items-center justify-center gap-2">
                    <Plus size={18} /> Add staff
                </button>
            </div>

            <div className="glass-card overflow-x-auto p-0">
                {staff === null && <p className="p-8 text-center text-sm font-medium text-slate-400">Loading...</p>}
                {staff && staff.length === 0 && (
                    <div className="flex flex-col items-center gap-2 p-12 text-center text-slate-400">
                        <UserCog size={40} />
                        <p className="font-bold text-slate-600">No reception staff yet</p>
                        <p className="text-sm">Until you add someone, walk-in tokens are given from the admin Token Queue.</p>
                    </div>
                )}
                {staff && staff.length > 0 && (
                    <table className="rtable w-full text-left text-sm">
                        <thead>
                            <tr className="border-b border-slate-100 text-xs font-semibold text-slate-400">
                                <th className="px-6 py-4">Name</th>
                                <th className="px-6 py-4">Email</th>
                                <th className="px-6 py-4">Phone</th>
                                <th className="px-6 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {staff.map((member) => (
                                <tr key={member._id} className="border-b border-slate-50">
                                    <td className="px-6 py-4 font-semibold text-slate-800">{member.name}</td>
                                    <td className="px-6 py-4 text-slate-600"><span className="inline-flex items-center gap-2"><Mail size={14} />{member.email}</span></td>
                                    <td className="px-6 py-4 text-slate-600">{member.phone ? <span className="inline-flex items-center gap-2"><Phone size={14} />{member.phone}</span> : '-'}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex justify-end gap-2">
                                            <button type="button" onClick={() => open(member)} title="Edit" aria-label={`Edit ${member.name}`} className="border border-slate-200 bg-white p-2.5 text-slate-400 transition-all hover:border-primary/20 hover:text-primary"><Edit2 size={16} /></button>
                                            <button type="button" onClick={() => remove(member)} title="Remove" aria-label={`Remove ${member.name}`} className="border border-slate-200 bg-white p-2.5 text-slate-400 transition-all hover:border-rose-200 hover:text-rose-500"><Trash2 size={16} /></button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            <Modal isOpen={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add reception staff' : 'Edit reception staff'} subtitle="Password: at least 8 characters, with letters and numbers" icon={UserCog}>
                <form onSubmit={save} className="space-y-4">
                    <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-500">Full name</span>
                        <input className="input-field bg-white" required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                    <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-500">Email (used to sign in)</span>
                        <input className="input-field bg-white" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
                    <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-500">Phone (optional)</span>
                        <input className="input-field bg-white" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
                    <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-500">{editing === 'new' ? 'Password' : 'New password (leave empty to keep the current one)'}</span>
                        <input className="input-field bg-white" type="password" autoComplete="new-password" required={editing === 'new'} minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
                    <p className="text-xs font-medium text-slate-400">Share the password with them in person. They can change it later from their Account page.</p>
                    <button type="submit" disabled={saving} className="btn-primary w-full py-3.5">{saving ? 'Saving...' : 'Save'}</button>
                </form>
            </Modal>
        </div>
    );
};

export default ManageReception;
