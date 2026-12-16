import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Trash2 } from 'lucide-react';
import API_BASE_URL from '../../config';
import LocationPicker from './LocationPicker';
import { hasPoint } from '../ui/geo';

const KINDS = { camp: 'Health camp', vaccination: 'Vaccination day', tip: 'Health tip' };
const EMPTY = { kind: 'camp', title: '', details: '', date: '', time: '', place: '', city: '', lat: null, lng: null };
const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const label = 'mb-1 block text-xs font-bold text-slate-500';

// Admins publish camps, vaccination days and tips; they appear on the public Health page
const HealthPosts = () => {
    const [posts, setPosts] = useState([]);
    const [form, setForm] = useState(EMPTY);
    const [saving, setSaving] = useState(false);

    const load = useCallback(() => {
        axios.get(`${API_BASE_URL}/api/admin/health-posts`, auth())
            .then(({ data }) => setPosts(data.data))
            .catch(() => toast.error('Failed to fetch health posts'));
    }, []);
    useEffect(() => { load(); }, [load]);

    const publish = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            await axios.post(`${API_BASE_URL}/api/admin/health-posts`, form, auth());
            toast.success('Published');
            setForm({ ...EMPTY, kind: form.kind });
            load();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to publish');
        } finally {
            setSaving(false);
        }
    };

    const remove = async (post) => {
        if (!window.confirm(`Delete "${post.title}"?`)) return;
        try {
            await axios.delete(`${API_BASE_URL}/api/admin/health-posts/${post.id}`, auth());
            toast.success('Deleted');
            load();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to delete');
        }
    };

    const input = (key, text, extra = {}) => (
        <label className="block">
            <span className={label}>{text}</span>
            <input value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="input-field w-full" {...extra} />
        </label>
    );

    return (
        <div className="space-y-6">
            <div className="border-b border-slate-200 pb-4">
                <h2 className="text-3xl font-semibold tracking-tight text-slate-800">Health Camps</h2>
                <p className="mt-1 font-medium text-slate-500">What you publish here is visible to everyone, without signing in.</p>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                <form onSubmit={publish} className="glass-card space-y-3 p-5">
                    <label className="block">
                        <span className={label}>Type</span>
                        <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className="input-field w-full">
                            {Object.entries(KINDS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                        </select>
                    </label>
                    {input('title', 'Title', { required: true, maxLength: 120 })}
                    <label className="block">
                        <span className={label}>Details</span>
                        <textarea value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} className="input-field h-28 w-full resize-none" required maxLength={2000} />
                    </label>
                    {form.kind !== 'tip' && (
                        <>
                            {input('date', 'Date', { type: 'date', required: true })}
                            {input('time', 'Time (for example 10 am to 2 pm)', { maxLength: 40 })}
                            {input('place', 'Place', { maxLength: 160 })}
                            {input('city', 'City or town', { maxLength: 60 })}
                            <LocationPicker
                                value={hasPoint(form) ? { lat: form.lat, lng: form.lng } : null}
                                onChange={(point) => setForm((old) => ({ ...old, lat: point?.lat ?? null, lng: point?.lng ?? null }))}
                                suggestion={[form.place, form.city].filter(Boolean).join(', ')}
                            />
                        </>
                    )}
                    <button type="submit" disabled={saving} className="btn-primary w-full">{saving ? 'Publishing...' : 'Publish'}</button>
                </form>

                <section className="space-y-3">
                    {posts.length === 0 && <p className="slot-note">Nothing published yet.</p>}
                    {posts.map((post) => (
                        <article key={post.id} className="glass-card flex items-start justify-between gap-3 p-4">
                            <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-500">{KINDS[post.kind]}{post.date ? ` · ${post.date}` : ''}</p>
                                <p className="font-semibold text-slate-800">{post.title}</p>
                                <p className="line-clamp-2 text-sm text-slate-600">{post.details}</p>
                            </div>
                            <button type="button" onClick={() => remove(post)} aria-label={`Delete ${post.title}`} className="p-2 text-rose-500 hover:bg-rose-50">
                                <Trash2 size={18} />
                            </button>
                        </article>
                    ))}
                </section>
            </div>
        </div>
    );
};

export default HealthPosts;
