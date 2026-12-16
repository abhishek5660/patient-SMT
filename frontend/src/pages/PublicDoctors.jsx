import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Activity, Clock, Search, Stethoscope, Ticket } from 'lucide-react';
import API_BASE_URL from '../config';
import { useAuth } from '../context/AuthContext';
import { useT, LanguageSwitch } from '../i18n/LanguageContext';
import { timingLines } from '../i18n/format';
import SlowHint from '../components/ui/SlowHint';
import { PublicLinks } from '../components/ui/PublicShell';
import { Stars } from '../components/ui/Stars';
import { StatusPill, tokenLabel, visitTime, waitText } from '../components/ui/queue';

const Figure = ({ label, value }) => (
    <div className="border border-slate-100 bg-slate-50 p-3">
        <p className="text-[11px] font-bold text-slate-500">{label}</p>
        <p className="mt-1 text-lg font-semibold tabular-nums text-slate-800">{value}</p>
    </div>
);

// Where is my token? Works with just the phone number used for booking.
const TokenLookup = () => {
    const { t } = useT();
    const [phone, setPhone] = useState('');
    const [searched, setSearched] = useState('');
    const [visits, setVisits] = useState(null);
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');

    const check = useCallback(async (number, quiet = false) => {
        if (!quiet) { setBusy(true); setProblem(''); }
        try {
            const { data } = await axios.post(`${API_BASE_URL}/api/public/token-status`, { phone: number });
            setVisits(data.data);
            setSearched(number);
            setProblem('');
        } catch (error) {
            if (!quiet) {
                setVisits(null);
                setProblem(error.response?.data?.message || t('Could not check right now. Please try again.'));
            }
        } finally {
            if (!quiet) setBusy(false);
        }
    }, [t]);

    // Keeps the answer fresh while the page stays open
    useEffect(() => {
        if (!searched) return undefined;
        const timer = setInterval(() => check(searched, true), 20000);
        return () => clearInterval(timer);
    }, [searched, check]);

    const submit = (e) => {
        e.preventDefault();
        check(phone.trim());
    };

    return (
        <section className="glass-card space-y-4 p-5 sm:p-6" aria-labelledby="where-token">
            <div className="flex items-center gap-3">
                <div className="bg-blue-500 p-2.5 text-white"><Ticket size={20} /></div>
                <div>
                    <h2 id="where-token" className="text-xl font-semibold text-slate-800">{t('Where is my token?')}</h2>
                    <p className="text-sm text-slate-500">{t("Enter the mobile number you used when booking. We'll show today's token.")}</p>
                </div>
            </div>

            <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
                <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="input-field flex-1"
                    placeholder="98765 43210"
                    aria-label={t('Mobile number')}
                    required
                />
                <button type="submit" disabled={busy} className="btn-primary sm:w-40">
                    {busy ? t('Checking...') : t('Check my token')}
                </button>
            </form>
            {busy && <SlowHint />}
            {problem && <p role="alert" className="text-sm font-semibold text-red-600">{problem}</p>}

            {visits && visits.length === 0 && (
                <p role="status" className="border-l-4 border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600">
                    {t('No token found for today with this number. Check the number, or book a visit first.')}
                </p>
            )}

            {visits && visits.map((visit) => {
                const waiting = ['waiting', 'approaching'].includes(visit.status);
                return (
                    <article key={`${visit.token}-${visit.doctor}`} className="border-2 border-slate-900">
                        <div className="flex items-center gap-4 bg-slate-900 p-4 text-white">
                            <p className="text-5xl font-semibold tabular-nums text-blue-500">{visit.token}</p>
                            <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold">Dr. {visit.doctor}</p>
                                <p className="text-xs opacity-70">{t('Today at {time}', { time: visitTime(visit.appointmentDate) })}</p>
                            </div>
                            <StatusPill status={visit.status} />
                        </div>
                        <div className="grid grid-cols-3 gap-2 p-3">
                            <Figure label={t('Now serving')} value={tokenLabel(visit.nowServing === null ? null : Number(visit.nowServing))} />
                            <Figure label={t('Patients ahead')} value={waiting ? visit.ahead : '—'} />
                            <Figure label={t('Approx. wait')} value={waiting ? waitText(visit.waitMinutes, t) : '—'} />
                        </div>
                        {visit.paused && waiting && (
                            <p className="px-4 pb-3 text-sm font-semibold text-slate-600">{t('The doctor’s queue is paused for a short while. Your token is safe.')}</p>
                        )}
                    </article>
                );
            })}
            {visits && visits.length > 0 && <p className="text-xs text-slate-500">{t('This updates by itself every few seconds.')}</p>}
        </section>
    );
};

const DoctorCard = ({ doctor, user }) => {
    const { t } = useT();
    const lines = timingLines(doctor.timings, t);

    return (
        <article className="glass-card flex flex-col gap-4 p-5">
            <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 flex-none items-center justify-center bg-slate-900 text-lg font-semibold text-blue-500">
                    {doctor.name.trim().charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900">Dr. {doctor.name}</h3>
                    <p className="text-sm font-bold text-primary">{doctor.specialization || t('General Practice')}</p>
                    {doctor.qualifications && <p className="text-xs text-slate-500">{doctor.qualifications}</p>}
                    {doctor.rating && (
                        <p className="mt-1 flex items-center gap-2 text-xs font-bold text-slate-600">
                            <Stars value={doctor.rating.average} size={14} /> {doctor.rating.average} ({doctor.rating.count})
                        </p>
                    )}
                </div>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                    <dt className="text-xs font-bold text-slate-400">{t('Experience')}</dt>
                    <dd className="font-semibold text-slate-800">{doctor.experience ? t('{n} years', { n: doctor.experience }) : '—'}</dd>
                </div>
                <div>
                    <dt className="text-xs font-bold text-slate-400">{t('Consultation fee')}</dt>
                    <dd className="font-semibold text-slate-800">{doctor.fee ? `₹${doctor.fee}` : '—'}</dd>
                </div>
            </dl>

            <div className="space-y-1 text-sm">
                <p className="flex items-center gap-2 text-xs font-bold text-slate-400"><Clock size={14} />{doctor.defaultTimings ? t('Usual clinic hours') : t('Timings')}</p>
                {lines.map((line) => (
                    <p key={line.days + line.hours} className="font-semibold text-slate-800">
                        {line.days} <span className="font-medium text-slate-500">· {line.hours}</span>
                    </p>
                ))}
            </div>

            <p className="border-l-4 border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                {doctor.nowServing !== null
                    ? t('Now serving token {token} · {n} waiting', { token: tokenLabel(doctor.nowServing), n: doctor.waiting })
                    : doctor.waiting > 0 ? t('{n} waiting today', { n: doctor.waiting }) : t('No queue right now')}
            </p>

            <div className="mt-auto">
                {!user && <Link to="/login" className="btn-primary block text-center">{t('Sign in to book')}</Link>}
                {user?.role === 'patient' && <Link to="/patient-dashboard/appointments" className="btn-primary block text-center">{t('Book appointment')}</Link>}
            </div>
        </article>
    );
};

const PublicDoctors = () => {
    const { t } = useT();
    const { user } = useAuth();
    const [doctors, setDoctors] = useState(null);
    const [failed, setFailed] = useState(false);
    const [query, setQuery] = useState('');

    const load = useCallback(async () => {
        setFailed(false);
        try {
            const { data } = await axios.get(`${API_BASE_URL}/api/public/doctors`);
            setDoctors(data.data);
        } catch {
            setFailed(true);
        }
    }, []);

    useEffect(() => {
        load();
        const timer = setInterval(() => axios.get(`${API_BASE_URL}/api/public/doctors`).then(({ data }) => setDoctors(data.data)).catch(() => {}), 30000);
        return () => clearInterval(timer);
    }, [load]);

    const shown = (doctors || []).filter((d) => `${d.name} ${d.specialization} ${d.qualifications}`.toLowerCase().includes(query.trim().toLowerCase()));
    const home = user ? (user.role === 'patient' ? '/patient-dashboard' : `/${user.role}-dashboard`) : '/login';

    return (
        <div className="min-h-screen">
            <header className="border-b-2 border-slate-900 bg-white">
                <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
                    <Link to={home} className="flex items-center gap-2">
                        <span className="bg-blue-500 p-2 text-white"><Activity size={20} /></span>
                        <span className="text-lg font-bold text-slate-900">MedCare</span>
                    </Link>
                    <div className="flex items-center gap-3">
                        <LanguageSwitch />
                        {user ? (
                            <Link to={home} className="btn-outline !px-4 !py-2 text-sm">{t('My dashboard')}</Link>
                        ) : (
                            <Link to="/login" className="btn-outline !px-4 !py-2 text-sm">{t('Sign In')}</Link>
                        )}
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-5xl space-y-8 p-4 pb-16 sm:p-8">
                <div>
                    <h1 className="text-3xl font-semibold tracking-tight text-slate-800 sm:text-4xl">{t('Find a doctor')}</h1>
                    <p className="mt-1 font-medium text-slate-500">{t('See who is available, their timings and fees. No sign-in needed.')}</p>
                </div>

                <PublicLinks />

                <TokenLookup />

                <section aria-labelledby="doctor-list" className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 id="doctor-list" className="flex items-center gap-2 text-xl font-semibold text-slate-800">
                            <Stethoscope size={20} /> {t('Our doctors')}
                        </h2>
                        <div className="relative w-full sm:w-72">
                            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                className="input-field !pl-9"
                                placeholder={t('Search by name or speciality')}
                                aria-label={t('Search by name or speciality')}
                            />
                        </div>
                    </div>

                    {!doctors && !failed && (
                        <div className="space-y-3">
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {[0, 1, 2].map((i) => <div key={i} className="skeleton h-64" />)}
                            </div>
                            <SlowHint />
                        </div>
                    )}
                    {failed && (
                        <div className="glass-card flex flex-col items-center gap-3 border-dashed px-6 py-12 text-center">
                            <p className="font-semibold text-slate-700">{t('Could not load the doctors.')}</p>
                            <button type="button" onClick={load} className="btn-outline">{t('Try again')}</button>
                        </div>
                    )}
                    {doctors && shown.length === 0 && (
                        <p className="glass-card border-dashed px-6 py-12 text-center font-semibold text-slate-600">
                            {doctors.length === 0 ? t('No doctors are listed yet.') : t('No doctor matches your search.')}
                        </p>
                    )}
                    {doctors && shown.length > 0 && (
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {shown.map((doctor) => <DoctorCard key={doctor.id} doctor={doctor} user={user} />)}
                        </div>
                    )}
                </section>
            </main>
        </div>
    );
};

export default PublicDoctors;
