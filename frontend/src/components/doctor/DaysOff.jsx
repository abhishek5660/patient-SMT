import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { CalendarOff, Trash2, Plus } from 'lucide-react';
import API_BASE_URL from '../../config';

const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const pad = (n) => String(n).padStart(2, '0');
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const show = (day) => new Date(`${day}T12:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const range = (entry) => (entry.from === entry.to ? show(entry.from) : `${show(entry.from)} to ${show(entry.to)}`);

// Days a doctor is away. Used by the doctor on their own profile and by an admin for any doctor
// (base is the leave address for whoever is being edited).
const DaysOff = ({ base, who = 'You' }) => {
    const [entries, setEntries] = useState(null);
    const [form, setForm] = useState({ from: '', to: '', note: '' });
    const [saving, setSaving] = useState(false);
    const [affected, setAffected] = useState([]);

    const load = useCallback(async () => {
        try {
            const { data } = await axios.get(`${API_BASE_URL}${base}`, auth());
            setEntries(data.data);
        } catch (error) {
            setEntries([]);
            toast.error(error.response?.data?.message || 'Could not load the days off');
        }
    }, [base]);

    useEffect(() => {
        setEntries(null);
        setAffected([]);
        load();
    }, [load]);

    const add = async (event) => {
        event.preventDefault();
        if (!form.from) return toast.error('Choose the first day of the leave');
        setSaving(true);
        try {
            const { data } = await axios.post(`${API_BASE_URL}${base}`, { from: form.from, to: form.to || form.from, note: form.note }, auth());
            setEntries(data.data);
            setAffected(data.affected || []);
            setForm({ from: '', to: '', note: '' });
            toast.success(data.affected?.length ? `Leave added. ${data.affected.length} booked patient(s) were told.` : 'Leave added. Patients cannot book these days.');
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not add the leave');
        } finally {
            setSaving(false);
        }
    };

    const remove = async (entry) => {
        if (!window.confirm(`Remove the leave for ${range(entry)}? Patients will be able to book those days again.`)) return;
        try {
            const { data } = await axios.delete(`${API_BASE_URL}${base}/${entry._id}`, auth());
            setEntries(data.data);
            setAffected([]);
            toast.success('Leave removed');
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not remove the leave');
        }
    };

    const min = localToday();

    return (
        <div className="space-y-5">
            <p className="text-sm font-medium text-gray-500">
                Patients cannot book {who === 'You' ? 'you' : who} on these days. Anyone who already has a visit in the range is told, and listed here so the visit can be moved or cancelled.
            </p>

            <form onSubmit={add} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-gray-500">
                    From
                    <input type="date" min={min} value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value, to: form.to && form.to < e.target.value ? e.target.value : form.to })} className="input-field mt-1" required />
                </label>
                <label className="block text-xs font-bold text-gray-500">
                    To (last day)
                    <input type="date" min={form.from || min} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} className="input-field mt-1" />
                </label>
                <label className="block text-xs font-bold text-gray-500 sm:col-span-2">
                    Note (only you and the admin see it)
                    <input type="text" maxLength={200} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="input-field mt-1" placeholder="Conference, surgery, family event..." />
                </label>
                <button type="submit" disabled={saving} className="btn-primary flex items-center justify-center gap-2 !py-3 disabled:opacity-60 sm:col-span-2">
                    <Plus size={16} /> {saving ? 'Adding...' : 'Add leave'}
                </button>
            </form>

            {affected.length > 0 && (
                <div className="border border-amber-200 bg-amber-50 p-4 text-sm">
                    <p className="font-bold text-amber-800">{affected.length} booked visit{affected.length === 1 ? '' : 's'} fall on these days. Those patients were told. Please move or cancel them:</p>
                    <ul className="mt-2 space-y-1 text-amber-900">
                        {affected.map((a) => (
                            <li key={a._id}>{a.patient} · {new Date(a.appointmentDate).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {a.reason}</li>
                        ))}
                    </ul>
                </div>
            )}

            {entries === null && <p className="text-sm font-medium text-gray-400">Loading...</p>}
            {entries && entries.length === 0 && (
                <p className="flex items-center gap-2 text-sm font-medium text-gray-400"><CalendarOff size={16} /> No days off planned.</p>
            )}
            {entries && entries.length > 0 && (
                <ul className="divide-y divide-gray-100 border border-gray-100 bg-white">
                    {entries.map((entry) => (
                        <li key={entry._id} className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="min-w-0">
                                <p className="font-semibold text-gray-900">{range(entry)}</p>
                                {entry.note && <p className="truncate text-sm text-gray-500">{entry.note}</p>}
                            </div>
                            <button type="button" onClick={() => remove(entry)} aria-label={`Remove leave ${range(entry)}`} className="p-2 text-gray-400 hover:text-rose-500">
                                <Trash2 size={18} />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export default DaysOff;
