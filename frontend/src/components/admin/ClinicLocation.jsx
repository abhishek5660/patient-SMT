import { useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import API_BASE_URL from '../../config';
import { auth } from '../../live';
import LocationPicker from './LocationPicker';
import { PageSkeleton } from '../ui/Loaders';
import { hasPoint } from '../ui/geo';

const label = 'mb-1 block text-xs font-bold text-slate-500';

// The clinic's address and pin, shown to everyone on the Map page
const ClinicLocation = () => {
    const [clinic, setClinic] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        // Not the cached public copy: the admin must see what is saved now
        axios.get(`${API_BASE_URL}/api/public/clinic?t=${Date.now()}`)
            .then(({ data }) => setClinic(data.data))
            .catch(() => toast.error('Failed to load the clinic details'));
    }, []);

    if (!clinic) return <PageSkeleton />;

    const set = (change) => setClinic((old) => ({ ...old, ...change }));

    const save = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            const { data } = await axios.put(`${API_BASE_URL}/api/admin/clinic`, clinic, auth());
            setClinic(data.data);
            toast.success('Saved');
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to save');
        } finally {
            setSaving(false);
        }
    };

    const input = (key, text, extra = {}) => (
        <label className="block">
            <span className={label}>{text}</span>
            <input value={clinic[key]} onChange={(e) => set({ [key]: e.target.value })} className="input-field w-full" {...extra} />
        </label>
    );

    return (
        <div className="space-y-6">
            <div className="border-b border-slate-200 pb-4">
                <h2 className="text-3xl font-semibold tracking-tight text-slate-800">Clinic Location</h2>
                <p className="mt-1 font-medium text-slate-500">Everyone can see this on the Map page, without signing in.</p>
            </div>
            <form onSubmit={save} className="glass-card max-w-xl space-y-3 p-5">
                {input('name', 'Clinic name', { maxLength: 120 })}
                {input('address', 'Address', { maxLength: 300 })}
                {input('phone', 'Phone', { type: 'tel', maxLength: 20 })}
                <LocationPicker
                    value={hasPoint(clinic) ? { lat: clinic.lat, lng: clinic.lng } : null}
                    onChange={(point) => set({ lat: point?.lat ?? null, lng: point?.lng ?? null })}
                    suggestion={clinic.address}
                />
                <button type="submit" disabled={saving} className="btn-primary w-full">{saving ? 'Saving...' : 'Save'}</button>
            </form>
        </div>
    );
};

export default ClinicLocation;
