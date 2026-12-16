import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Droplet, Phone, Search } from 'lucide-react';
import API_BASE_URL from '../../config';
import { useAuth } from '../../context/AuthContext';
import { useT, uiLocale } from '../../i18n/LanguageContext';
import MapView from '../ui/MapView';

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const field = 'input-field w-full';
const label = 'mb-1 block text-xs font-bold text-slate-500';

// Join the donor list, or look for donors
const BloodDonors = () => {
    const { t } = useT();
    const { setUser } = useAuth();
    const [mine, setMine] = useState({ bloodGroup: '', city: '', lastDonated: '', available: false, phone: '' });
    const [query, setQuery] = useState({ bloodGroup: '', city: '' });
    const [results, setResults] = useState(null);
    const [saving, setSaving] = useState(false);
    const [searching, setSearching] = useState(false);
    // The town that was searched, and its place on the map once asked for
    const [town, setTown] = useState('');
    const [area, setArea] = useState(null);

    const show = (u) => {
        const bloodGroup = u.bloodGroup || '';
        setMine({ bloodGroup, city: u.city || '', lastDonated: u.donor?.lastDonated?.slice(0, 10) || '', available: Boolean(u.donor?.available), phone: u.phone || '' });
        setQuery((q) => ({ bloodGroup: q.bloodGroup || bloodGroup, city: q.city || u.city || '' }));
    };

    useEffect(() => {
        axios.get(`${API_BASE_URL}/api/auth/profile`, auth())
            .then(({ data }) => show(data))
            .catch(() => toast.error(t('Failed to load profile')));
    }, [t]);

    const save = async (available) => {
        setSaving(true);
        try {
            const { data } = await axios.put(`${API_BASE_URL}/api/users/profile`, {
                bloodGroup: mine.bloodGroup, city: mine.city, lastDonated: mine.lastDonated, donorAvailable: available
            }, auth());
            show(data.data);
            setUser((u) => ({ ...u, ...data.data }));
            toast.success(available ? t('You are now listed as a blood donor. Thank you!') : t('You are not listed as a donor'));
        } catch (error) {
            toast.error(error.response?.data?.message || t('Failed to update profile'));
        } finally {
            setSaving(false);
        }
    };

    const search = async (event) => {
        event.preventDefault();
        setSearching(true);
        try {
            const { data } = await axios.get(`${API_BASE_URL}/api/donors`, { ...auth(), params: query });
            setResults(data.data);
            setTown(query.city.trim());
            setArea(null);
        } catch (error) {
            setResults(null);
            toast.error(error.response?.data?.message || t('Could not check right now. Please try again.'));
        } finally {
            setSearching(false);
        }
    };

    const showArea = async () => {
        try {
            const { data } = await axios.get(`${API_BASE_URL}/api/places/find`, { ...auth(), params: { q: town } });
            if (data.data) setArea(data.data);
            else toast.info(t('This town was not found on the map'));
        } catch {
            toast.error(t('The map is not available right now'));
        }
    };

    const groupSelect = (value, onChange) => (
        <select value={value} onChange={(e) => onChange(e.target.value)} className={field} required>
            <option value="">{t('Select')}</option>
            {GROUPS.map((g) => <option key={g}>{g}</option>)}
        </select>
    );

    return (
        <div className="space-y-6 pb-10">
            <div>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-800">{t('Blood Donors')}</h1>
                <p className="mt-1 font-medium text-slate-500">{t('Find a donor nearby, or offer to be one.')}</p>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                <section className="glass-card space-y-4 p-5">
                    <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-800"><Search size={20} /> {t('Find a donor')}</h2>
                    <form onSubmit={search} className="space-y-3">
                        <label className="block"><span className={label}>{t('Blood Group')}</span>{groupSelect(query.bloodGroup, (v) => setQuery({ ...query, bloodGroup: v }))}</label>
                        <label className="block">
                            <span className={label}>{t('City or town')}</span>
                            <input value={query.city} onChange={(e) => setQuery({ ...query, city: e.target.value })} className={field} maxLength={60} required />
                        </label>
                        <button type="submit" disabled={searching} className="btn-primary w-full">{searching ? t('Checking...') : t('Search donors')}</button>
                    </form>

                    {results?.length === 0 && <p className="slot-note">{t('No donor found. Try a nearby town, and contact a blood bank too.')}</p>}
                    {results?.map((donor) => (
                        <div key={donor.id} className="flex flex-wrap items-center gap-3 border border-slate-100 p-3">
                            <span className="flex h-12 w-12 items-center justify-center bg-red-600 text-lg font-bold text-white">{donor.bloodGroup}</span>
                            <div className="min-w-[9rem] flex-1">
                                <p className="font-semibold text-slate-800">{donor.name}</p>
                                <p className="text-sm text-slate-500">
                                    {donor.city}
                                    {donor.lastDonated ? ` · ${t('Last donated {date}', { date: new Date(donor.lastDonated).toLocaleDateString(uiLocale(), { month: 'short', year: 'numeric' }) })}` : ''}
                                </p>
                            </div>
                            <a href={`tel:${donor.phone}`} className="btn-outline flex items-center gap-2 !py-2 text-sm"><Phone size={16} /> {donor.phone}</a>
                        </div>
                    ))}
                    {results && town && !area && (
                        <button type="button" onClick={showArea} className="btn-outline w-full !py-2 text-sm">{t('Show a map of {city}', { city: town })}</button>
                    )}
                    {area && (
                        <div className="space-y-1">
                            <MapView lat={area.lat} lng={area.lng} span={0.06} marker={false} title={t('Map of {name}', { name: town })} />
                            <p className="text-xs font-medium text-slate-500">{t('This is only a map of the town. No donor’s location is shown.')}</p>
                        </div>
                    )}
                </section>

                <section className="glass-card space-y-4 p-5">
                    <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-800"><Droplet size={20} /> {t('Be a donor')}</h2>
                    <p role="status" className="slot-note">
                        {mine.available ? t('You are listed as a donor.') : t('You are not listed as a donor.')}
                    </p>
                    <form onSubmit={(e) => { e.preventDefault(); save(true); }} className="space-y-3">
                        <label className="block"><span className={label}>{t('Blood Group')}</span>{groupSelect(mine.bloodGroup, (v) => setMine({ ...mine, bloodGroup: v }))}</label>
                        <label className="block">
                            <span className={label}>{t('City or town')}</span>
                            <input value={mine.city} onChange={(e) => setMine({ ...mine, city: e.target.value })} className={field} maxLength={60} required />
                        </label>
                        <label className="block">
                            <span className={label}>{t('Last donation date (optional)')}</span>
                            <input type="date" value={mine.lastDonated} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setMine({ ...mine, lastDonated: e.target.value })} className={field} />
                        </label>
                        <p className="text-xs font-medium text-slate-500">
                            {t('When you are listed, signed-in MedCare users can see your name, blood group, city and phone number.')}
                        </p>
                        {!mine.phone && (
                            <p className="text-xs font-semibold text-red-600">
                                <Link to="/patient-dashboard/profile" className="underline">{t('Add your phone number in your profile first.')}</Link>
                            </p>
                        )}
                        <button type="submit" disabled={saving} className="btn-primary w-full">{mine.available ? t('Save details') : t('List me as a donor')}</button>
                        {mine.available && (
                            <button type="button" disabled={saving} onClick={() => save(false)} className="btn-outline w-full">{t('Remove me from the list')}</button>
                        )}
                    </form>
                </section>
            </div>
        </div>
    );
};

export default BloodDonors;
