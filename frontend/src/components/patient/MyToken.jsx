import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useQueueData } from '../../live';
import { useT } from '../../i18n/LanguageContext';
import { PageSkeleton } from '../ui/Loaders';
import JoinVideo from '../ui/JoinVideo';
import LeaveAlert from './LeaveAlert';
import { LiveDot, QueueMessage, StatusPill, tokenLabel, visitDate, visitTime, waitText } from '../ui/queue';

const NOTE = {
    confirmed: 'Your visit is booked. The live queue opens on the day of your appointment.',
    waiting: 'Please wait. We will tell you about 15 minutes before your turn.',
    approaching: 'Your turn is expected in about 15 minutes. Please be ready.',
    your_turn: 'Your token is now active. Please proceed for your consultation.',
    in_progress: 'You are with the doctor.',
    completed: 'Your visit is complete.',
    cancelled: 'This appointment was cancelled.',
    no_show: 'You were marked as not present. Please contact the front desk.',
};

const Figure = ({ label, value }) => (
    <div className="border border-slate-100 bg-slate-50 p-3 sm:p-4">
        <p className="text-[11px] font-bold text-slate-500">{label}</p>
        <p className="mt-1 text-lg font-semibold tabular-nums text-slate-800 sm:text-2xl">{value}</p>
    </div>
);

const TodayCard = ({ visit }) => {
    const { t } = useT();
    const waiting = ['waiting', 'approaching'].includes(visit.status);
    const urgent = ['approaching', 'your_turn'].includes(visit.status);

    return (
        <motion.article layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass-card overflow-hidden">
            <div className="flex flex-col md:flex-row">
                <div className="flex flex-col items-center justify-center bg-slate-900 px-10 py-8 text-white md:w-64">
                    <p className="text-xs font-bold tracking-[0.3em] opacity-70">{t('YOUR TOKEN')}</p>
                    <p className="text-7xl font-semibold tabular-nums text-blue-500">{tokenLabel(visit.token)}</p>
                </div>

                <div className="flex-1 space-y-4 p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h2 className="text-xl font-semibold text-slate-800">Dr. {visit.doctor.name}</h2>
                            <p className="text-sm font-medium text-slate-500">
                                {visit.doctor.specialization ? `${visit.doctor.specialization} · ` : ''}{t('Today at {time}', { time: visitTime(visit.appointmentDate) })}
                            </p>
                        </div>
                        <StatusPill status={visit.status} />
                    </div>

                    <div className="grid grid-cols-3 gap-2 sm:gap-3">
                        <Figure label={t('Now serving')} value={tokenLabel(visit.nowServing)} />
                        <Figure label={t('Patients ahead')} value={waiting ? visit.ahead : '—'} />
                        <Figure label={t('Approx. wait')} value={waiting ? waitText(visit.waitMinutes, t) : '—'} />
                    </div>

                    {visit.mode === 'video' && !['completed', 'cancelled', 'no_show'].includes(visit.status) && (
                        <JoinVideo appointmentId={visit.id} className="btn-primary w-full" />
                    )}

                    {waiting && visit.mode !== 'video' && <LeaveAlert visit={visit} />}

                    <p role="status" className={`border-l-4 px-4 py-3 text-sm font-semibold ${urgent ? 'border-blue-500 bg-blue-50 text-slate-800' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                        {visit.paused && waiting ? t('The doctor’s queue is paused for a short while. Your token is safe.') : t(NOTE[visit.status] || '')}
                    </p>
                </div>
            </div>
        </motion.article>
    );
};

const MyToken = () => {
    const { t } = useT();
    const { data, loading, error, reload } = useQueueData('/api/queue/mine');

    if (loading) return <PageSkeleton />;
    if (!data) return <QueueMessage title={t('Could not load your token')} text={t('Check your connection and try again.')} onRetry={reload} />;

    // Visits still to happen come first
    const closed = (v) => Number(['completed', 'cancelled', 'no_show'].includes(v.status));
    const todays = data.visits.filter((v) => v.day === data.today).sort((a, b) => closed(a) - closed(b));
    const later = data.visits.filter((v) => v.day !== data.today);

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-semibold tracking-tight text-slate-800 sm:text-4xl">{t('My Token & Appointment Status')}</h1>
                    <p className="mt-1 font-medium text-slate-500">{t('This page updates by itself.')}</p>
                </div>
                <LiveDot />
            </div>
            {error && <p className="text-sm font-semibold text-red-600">{t('Connection problem. Showing the last known status.')}</p>}

            {todays.map((visit) => <TodayCard key={visit.id} visit={visit} />)}

            {later.length > 0 && (
                <section className="glass-card p-5 sm:p-6">
                    <h2 className="mb-4 text-lg font-semibold text-slate-800">{t('Coming up')}</h2>
                    <ul className="divide-y divide-slate-100">
                        {later.map((visit) => (
                            <li key={visit.id} className="flex flex-wrap items-center gap-4 py-3">
                                <span className="flex h-14 w-16 items-center justify-center bg-slate-900 text-xl font-semibold tabular-nums text-blue-500">{tokenLabel(visit.token)}</span>
                                <div className="min-w-0 flex-1">
                                    <p className="font-semibold text-slate-800">Dr. {visit.doctor.name}</p>
                                    <p className="text-sm text-slate-500">{t('{date} at {time}', { date: visitDate(visit.appointmentDate), time: visitTime(visit.appointmentDate) })}</p>
                                </div>
                                <StatusPill status={visit.status} />
                                {visit.mode === 'video' && visit.status !== 'cancelled' && (
                                    <JoinVideo appointmentId={visit.id} className="btn-outline !py-2 text-sm" />
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {data.visits.length === 0 && (
                <QueueMessage title={t('No token yet')} text={t('Book a visit and your token number appears here at once.')} />
            )}
            <Link to="/patient-dashboard/appointments" className="btn-outline inline-block">{t('Book or manage appointments')}</Link>
        </div>
    );
};

export default MyToken;
