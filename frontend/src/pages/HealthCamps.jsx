import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { CalendarDays, Lightbulb, MapPin, Navigation, Syringe, Tent } from 'lucide-react';
import MapView from '../components/ui/MapView';
import { directionsUrl, hasPoint } from '../components/ui/geo';
import API_BASE_URL from '../config';
import { useT, uiLocale } from '../i18n/LanguageContext';
import PublicShell, { PublicLinks } from '../components/ui/PublicShell';
import SlowHint from '../components/ui/SlowHint';

const dateText = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(uiLocale(), { weekday: 'short', day: 'numeric', month: 'long' });

const Event = ({ post }) => {
    const { t } = useT();
    const Icon = post.kind === 'camp' ? Tent : Syringe;
    // The map is loaded only when asked for, to save mobile data
    const [open, setOpen] = useState(false);
    const words = [post.place, post.city].filter(Boolean).join(', ');
    return (
        <article className="glass-card flex gap-4 p-4 sm:p-5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center bg-slate-900 text-blue-500"><Icon size={22} /></span>
            <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-bold text-slate-500">{post.kind === 'camp' ? t('Health camp') : t('Vaccination day')}</p>
                <h3 className="text-lg font-semibold text-slate-800">{post.title}</h3>
                <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-slate-700">
                    <CalendarDays size={15} /> {dateText(post.date)}{post.time ? ` · ${post.time}` : ''}
                </p>
                {(post.place || post.city) && (
                    <p className="flex items-center gap-2 text-sm text-slate-600"><MapPin size={15} /> {[post.place, post.city].filter(Boolean).join(', ')}</p>
                )}
                <p className="whitespace-pre-line text-sm text-slate-600">{post.details}</p>
                {(words || hasPoint(post)) && (
                    <div className="flex flex-wrap gap-2 pt-2">
                        {hasPoint(post) && (
                            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="btn-outline flex items-center gap-2 !px-3 !py-1.5 text-sm">
                                <MapPin size={15} /> {open ? t('Hide map') : t('Show map')}
                            </button>
                        )}
                        <a href={directionsUrl(post, words)} target="_blank" rel="noreferrer" className="btn-outline flex items-center gap-2 !px-3 !py-1.5 text-sm">
                            <Navigation size={15} /> {t('Get directions')}
                        </a>
                    </div>
                )}
                {open && hasPoint(post) && <MapView lat={post.lat} lng={post.lng} title={t('Map of {name}', { name: post.title })} className="h-56" />}
            </div>
        </article>
    );
};

const HealthContent = () => {
    const { t } = useT();
    const [data, setData] = useState(null);
    const [failed, setFailed] = useState(false);

    const load = useCallback(() => {
        axios.get(`${API_BASE_URL}/api/public/health-posts`)
            .then(({ data: body }) => { setData(body.data); setFailed(false); })
            .catch(() => setFailed(true));
    }, []);
    useEffect(() => { load(); }, [load]);

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-800">{t('Health camps and tips')}</h1>
                <p className="mt-1 font-medium text-slate-500">{t('Upcoming camps, vaccination days and health advice.')}</p>
            </div>

            {!data && !failed && <><p className="slot-note animate-pulse">{t('Please wait...')}</p><SlowHint /></>}
            {failed && !data && (
                <div className="slot-note">
                    {t('Could not load the health posts.')}{' '}
                    <button type="button" onClick={load} className="font-bold underline">{t('Try again')}</button>
                </div>
            )}

            {data && (
                <>
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold text-slate-800">{t('Upcoming')}</h2>
                        {data.events.length === 0 && <p className="slot-note">{t('No camps or vaccination days are planned right now.')}</p>}
                        {data.events.map((post) => <Event key={post.id} post={post} />)}
                    </section>

                    {data.tips.length > 0 && (
                        <section className="space-y-3">
                            <h2 className="text-lg font-semibold text-slate-800">{t('Health tips')}</h2>
                            {data.tips.map((post) => (
                                <article key={post.id} className="glass-card flex gap-3 p-4">
                                    <Lightbulb size={20} className="mt-0.5 shrink-0 text-amber-500" />
                                    <div>
                                        <h3 className="font-semibold text-slate-800">{post.title}</h3>
                                        <p className="whitespace-pre-line text-sm text-slate-600">{post.details}</p>
                                    </div>
                                </article>
                            ))}
                        </section>
                    )}
                </>
            )}
        </div>
    );
};

// `embedded` when shown inside a signed-in dashboard
const HealthCamps = ({ embedded = false }) => (embedded
    ? <HealthContent />
    : <PublicShell><PublicLinks /><HealthContent /></PublicShell>);

export default HealthCamps;
