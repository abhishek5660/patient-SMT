// Where the clinic is, and help close by
import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Ambulance, Droplet, Hospital, MapPin, Navigation, Phone, Pill } from 'lucide-react';
import API_BASE_URL from '../config';
import { useT } from '../i18n/LanguageContext';
import PublicShell, { PublicLinks } from '../components/ui/PublicShell';
import SlowHint from '../components/ui/SlowHint';
import MapView from '../components/ui/MapView';
import { directionsUrl, hasPoint, searchUrl } from '../components/ui/geo';

const NEARBY = [
    ['Hospitals', 'hospital near me', Hospital],
    ['Medical stores', 'medical store near me', Pill],
    ['Blood banks', 'blood bank near me', Droplet],
];

const MapContent = () => {
    const { t } = useT();
    const [clinic, setClinic] = useState(null);
    const [failed, setFailed] = useState(false);

    const load = useCallback(() => {
        axios.get(`${API_BASE_URL}/api/public/clinic`)
            .then(({ data }) => { setClinic(data.data); setFailed(false); })
            .catch(() => setFailed(true));
    }, []);
    useEffect(() => { load(); }, [load]);

    const set = clinic && (hasPoint(clinic) || clinic.address);

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-800">{t('Map')}</h1>
                <p className="mt-1 font-medium text-slate-500">{t('Find the clinic and help close to you.')}</p>
            </div>

            {!clinic && !failed && <><p className="slot-note animate-pulse">{t('Please wait...')}</p><SlowHint /></>}
            {failed && (
                <div className="slot-note">
                    {t('Could not load the map.')}{' '}
                    <button type="button" onClick={load} className="font-bold underline">{t('Try again')}</button>
                </div>
            )}

            {clinic && (
                <section className="glass-card space-y-3 p-4 sm:p-5">
                    <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-800"><MapPin size={20} /> {clinic.name || t('Our clinic')}</h2>
                    {!set && <p className="slot-note">{t('The clinic has not set its location yet.')}</p>}
                    {clinic.address && <p className="whitespace-pre-line text-sm font-medium text-slate-600">{clinic.address}</p>}
                    {hasPoint(clinic) && <MapView lat={clinic.lat} lng={clinic.lng} title={t('Map of the clinic')} className="h-72" />}
                    <div className="grid gap-2 sm:grid-cols-2">
                        {set && (
                            <a href={directionsUrl(clinic, clinic.address)} target="_blank" rel="noreferrer" className="btn-primary flex items-center justify-center gap-2">
                                <Navigation size={18} /> {t('Get directions')}
                            </a>
                        )}
                        {clinic.phone && (
                            <a href={`tel:${clinic.phone}`} className="btn-outline flex items-center justify-center gap-2"><Phone size={18} /> {clinic.phone}</a>
                        )}
                    </div>
                </section>
            )}

            <section className="space-y-3">
                <h2 className="text-lg font-semibold text-slate-800">{t('Near you')}</h2>
                <div className="grid gap-2 sm:grid-cols-3">
                    {NEARBY.map(([text, words, Icon]) => (
                        <a key={text} href={searchUrl(words)} target="_blank" rel="noreferrer" className="btn-outline flex items-center justify-center gap-2">
                            <Icon size={18} /> {t(text)}
                        </a>
                    ))}
                </div>
                <p className="text-xs font-medium text-slate-500">{t('These open Google Maps, which uses your phone’s location.')}</p>
                <a href="tel:108" className="flex items-center justify-center gap-2 bg-red-600 px-4 py-3 text-lg font-bold text-white">
                    <Ambulance size={22} /> {t('Ambulance: call 108')}
                </a>
            </section>
        </div>
    );
};

// `embedded` when shown inside a signed-in dashboard
const ClinicMap = ({ embedded = false }) => (embedded
    ? <MapContent />
    : <PublicShell><PublicLinks /><MapContent /></PublicShell>);

export default ClinicMap;
