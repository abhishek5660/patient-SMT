import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Activity, Droplets, Heart, Trash2 } from 'lucide-react';
import {
    AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import API_BASE_URL from '../../config';
import { auth } from '../../live';
import { useT } from '../../i18n/LanguageContext';
import { PageSkeleton } from '../ui/Loaders';
import { ChartTooltip, verticalGradient } from '../ui/Charts';
import { CHART_COLORS, AXIS_TICK, GRID_STROKE, LINE_CURSOR } from '../ui/chartTheme';
import {
    bpTone, heartTone, sugarTone, TONE_TEXT, TONE_CLASS, TIMING_TEXT, formatWhen, formatDay, localInputValue
} from '../ui/vitals';

const PERIODS = [7, 30, 90];
const label = 'mb-1 block text-xs font-bold text-slate-500';
const blank = () => ({ systolic: '', diastolic: '', heartRate: '', glucose: '', glucoseTiming: 'fasting', takenAt: localInputValue(), note: '' });

export const ToneBadge = ({ tone }) => {
    const { t } = useT();
    if (!tone) return null;
    return <span className={`border px-2 py-0.5 text-[11px] font-bold ${TONE_CLASS[tone]}`}>{t(TONE_TEXT[tone])}</span>;
};

// A time-based chart that shows a friendly message when there is nothing to draw
export const VitalChart = ({ title, icon: Icon, data, children, height = 'h-52' }) => {
    const { t } = useT();
    return (
        <section className="glass-card p-4 sm:p-6">
            <div className="mb-4 flex items-center gap-2">
                <div className="p-2 text-slate-800"><Icon size={18} /></div>
                <h2 className="font-bold text-slate-800">{title}</h2>
            </div>
            {data.length === 0 ? (
                <p className="flex h-40 items-center justify-center border-2 border-dashed border-slate-300 px-4 text-center text-sm font-semibold text-slate-500">{t('No readings in this period yet.')}</p>
            ) : (
                <div className={height}>
                    <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
                </div>
            )}
        </section>
    );
};

const axisProps = {
    dataKey: 'ts', type: 'number', scale: 'time', domain: ['dataMin', 'dataMax'],
    axisLine: false, tickLine: false, tick: AXIS_TICK, tickFormatter: formatDay, dy: 8, minTickGap: 28, padding: { left: 12, right: 12 },
};

const tip = (props) => <ChartTooltip {...props} label={props.label ? formatWhen(props.label) : ''} />;

const MyVitals = () => {
    const { t } = useT();
    const [days, setDays] = useState(7);
    const [result, setResult] = useState(null);
    const [form, setForm] = useState(blank);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => axios.get(`${API_BASE_URL}/api/vitals?days=${days}`, auth())
        .then(({ data }) => setResult(data.data))
        .catch(() => toast.error(t('Could not load your readings.'))), [days, t]);

    useEffect(() => { load(); }, [load]);

    const rows = useMemo(() => (result?.readings || []).map((r) => ({ ...r, ts: new Date(r.takenAt).getTime() })).sort((a, b) => a.ts - b.ts), [result]);
    if (!result) return <PageSkeleton />;

    const { summary } = result;
    const set = (change) => setForm((f) => ({ ...f, ...change }));
    const num = (key, text, extra = {}) => (
        <label className="block">
            <span className={label}>{t(text)}</span>
            <input type="number" inputMode="numeric" min="0" step="1" value={form[key]} onChange={(e) => set({ [key]: e.target.value })} className="input-field w-full" {...extra} />
        </label>
    );

    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            const body = { ...form, takenAt: form.takenAt ? new Date(form.takenAt).toISOString() : undefined };
            if (!body.glucose) delete body.glucoseTiming;
            await axios.post(`${API_BASE_URL}/api/vitals`, body, auth());
            toast.success(t('Reading saved'));
            setForm(blank());
            await load();
        } catch (error) {
            toast.error(error.response?.data?.message ? t(error.response.data.message) : t('Operation failed'));
        } finally {
            setBusy(false);
        }
    };

    const remove = async (id) => {
        if (!window.confirm(t('Delete this reading?'))) return;
        try {
            await axios.delete(`${API_BASE_URL}/api/vitals/${id}`, auth());
            toast.success(t('Reading deleted'));
            await load();
        } catch {
            toast.error(t('Operation failed'));
        }
    };

    const bp = summary.bloodPressure.latest;
    const hr = summary.heartRate.latest;
    const gl = summary.glucose.latest;
    const bpRows = rows.filter((r) => r.systolic !== null);
    const hrRows = rows.filter((r) => r.heartRate !== null);
    const glRows = rows.filter((r) => r.glucose !== null);
    const history = [...rows].reverse();

    const stat = (title, icon, value, unit, tone, note) => {
        const Icon = icon;
        return (
            <div className="glass-card p-4">
                <span className="flex items-center gap-2 text-xs font-bold text-slate-500"><Icon size={16} className="shrink-0" /> {title}</span>
                {value ? (
                    <p className="mt-2 flex flex-wrap items-baseline gap-x-1 text-2xl font-bold text-slate-900">{value} <span className="text-xs font-semibold text-slate-400">{unit}</span></p>
                ) : (
                    <p className="mt-2 text-sm font-semibold text-slate-400">{t('No reading yet')}</p>
                )}
                {tone && <div className="mt-2"><ToneBadge tone={tone} /></div>}
                {note && <p className="mt-2 text-xs font-semibold text-slate-500">{note}</p>}
            </div>
        );
    };

    return (
        <div className="space-y-6 pb-10">
            <div>
                <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight text-slate-800"><Activity size={28} className="text-primary" /> {t('Health Readings')}</h1>
                <p className="mt-1 font-medium text-slate-500">{t('Write down your blood pressure, heart rate and sugar, and watch how they change.')}</p>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                <form onSubmit={save} className="glass-card space-y-3 p-5 lg:col-span-1">
                    <h2 className="font-bold text-slate-800">{t('Add a reading')}</h2>
                    <p className="slot-note text-left">{t('Fill in only what you measured.')}</p>
                    <div className="grid grid-cols-2 gap-3">
                        {num('systolic', 'Upper BP', { placeholder: '120', max: 260 })}
                        {num('diastolic', 'Lower BP', { placeholder: '80', max: 160 })}
                    </div>
                    {num('heartRate', 'Heart rate (beats per minute)', { placeholder: '72', max: 220 })}
                    {num('glucose', 'Blood sugar (mg/dL)', { placeholder: '95', max: 600 })}
                    {form.glucose !== '' && (
                        <label className="block">
                            <span className={label}>{t('When was the sugar checked?')}</span>
                            <select value={form.glucoseTiming} onChange={(e) => set({ glucoseTiming: e.target.value })} className="input-field w-full">
                                {Object.entries(TIMING_TEXT).map(([value, text]) => <option key={value} value={value}>{t(text)}</option>)}
                            </select>
                        </label>
                    )}
                    <label className="block">
                        <span className={label}>{t('Date and time')}</span>
                        <input type="datetime-local" value={form.takenAt} max={localInputValue()} onChange={(e) => set({ takenAt: e.target.value })} className="input-field w-full" />
                    </label>
                    <label className="block">
                        <span className={label}>{t('Note (optional)')}</span>
                        <input value={form.note} maxLength={200} onChange={(e) => set({ note: e.target.value })} className="input-field w-full" />
                    </label>
                    <button type="submit" disabled={busy} className="btn-primary w-full">{t('Save reading')}</button>
                </form>

                <div className="space-y-6 lg:col-span-2">
                    <div className="flex flex-wrap items-center gap-2">
                        {PERIODS.map((p) => (
                            <button key={p} type="button" onClick={() => setDays(p)} aria-pressed={days === p}
                                className={`border-2 border-slate-900 px-3 py-1.5 text-sm font-bold ${days === p ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}`}>
                                {t('Last {n} days', { n: p })}
                            </button>
                        ))}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                        {stat(t('Blood pressure'), Activity, bp && `${bp.systolic}/${bp.diastolic}`, 'mmHg', bp && bpTone(bp.systolic, bp.diastolic),
                            summary.bloodPressure.avgSystolic && t('Average {value}', { value: `${summary.bloodPressure.avgSystolic}/${summary.bloodPressure.avgDiastolic}` }))}
                        {stat(t('Heart rate'), Heart, hr && hr.value, t('bpm'), hr && heartTone(hr.value),
                            summary.heartRate.avg && t('Average {value}', { value: summary.heartRate.avg }))}
                        {stat(t('Blood sugar'), Droplets, gl && gl.value, 'mg/dL', gl && sugarTone(gl.value, gl.timing),
                            summary.glucose.avg && t('Average {value}', { value: summary.glucose.avg }))}
                    </div>

                    <VitalChart title={t('Blood pressure')} icon={Activity} data={bpRows}>
                        <LineChart data={bpRows} margin={{ top: 10, right: 8, left: -18, bottom: 4 }}>
                            <CartesianGrid strokeDasharray="4 6" vertical={false} stroke={GRID_STROKE} />
                            <XAxis {...axisProps} />
                            <YAxis axisLine={false} tickLine={false} tick={AXIS_TICK} domain={['dataMin - 10', 'dataMax + 10']} />
                            <Tooltip cursor={LINE_CURSOR} content={tip} />
                            <Line type="monotone" dataKey="systolic" name={t('Upper BP')} stroke={CHART_COLORS.iris} strokeWidth={3} dot={{ r: 4, fill: '#fff', strokeWidth: 2.5 }} activeDot={{ r: 6 }} />
                            <Line type="monotone" dataKey="diastolic" name={t('Lower BP')} stroke={CHART_COLORS.orchid} strokeWidth={3} dot={{ r: 4, fill: '#fff', strokeWidth: 2.5 }} activeDot={{ r: 6 }} />
                        </LineChart>
                    </VitalChart>

                    <div className="grid gap-6 md:grid-cols-2">
                        <VitalChart title={t('Heart rate')} icon={Heart} data={hrRows}>
                            <AreaChart data={hrRows} margin={{ top: 10, right: 8, left: -18, bottom: 4 }}>
                                <defs>{verticalGradient('myHeart', CHART_COLORS.iris, CHART_COLORS.iris, 0.3)}</defs>
                                <CartesianGrid strokeDasharray="4 6" vertical={false} stroke={GRID_STROKE} />
                                <XAxis {...axisProps} />
                                <YAxis axisLine={false} tickLine={false} tick={AXIS_TICK} domain={['dataMin - 10', 'dataMax + 10']} />
                                <Tooltip cursor={LINE_CURSOR} content={tip} />
                                <Area type="monotone" dataKey="heartRate" name={t('Heart rate')} stroke={CHART_COLORS.iris} strokeWidth={3} fill="url(#myHeart)" dot={{ r: 4, fill: '#fff', stroke: CHART_COLORS.iris, strokeWidth: 2.5 }} activeDot={{ r: 6 }} />
                            </AreaChart>
                        </VitalChart>
                        <VitalChart title={t('Blood sugar')} icon={Droplets} data={glRows}>
                            <AreaChart data={glRows} margin={{ top: 10, right: 8, left: -18, bottom: 4 }}>
                                <defs>{verticalGradient('mySugar', CHART_COLORS.orchid, CHART_COLORS.orchid, 0.25)}</defs>
                                <CartesianGrid strokeDasharray="4 6" vertical={false} stroke={GRID_STROKE} />
                                <XAxis {...axisProps} />
                                <YAxis axisLine={false} tickLine={false} tick={AXIS_TICK} domain={['dataMin - 10', 'dataMax + 10']} />
                                <Tooltip cursor={LINE_CURSOR} content={tip} />
                                <Area type="monotone" dataKey="glucose" name={t('Blood sugar')} stroke={CHART_COLORS.orchid} strokeWidth={3} fill="url(#mySugar)" dot={{ r: 4, fill: '#fff', stroke: CHART_COLORS.orchid, strokeWidth: 2.5 }} activeDot={{ r: 6 }} />
                            </AreaChart>
                        </VitalChart>
                    </div>
                </div>
            </div>

            <section className="glass-card p-4 sm:p-6">
                <h2 className="mb-3 font-bold text-slate-800">{t('Your readings')}</h2>
                {history.length === 0 ? (
                    <p className="text-sm font-semibold text-slate-500">{t('No readings in this period yet.')}</p>
                ) : (
                    <ul className="divide-y divide-slate-200">
                        {history.map((r) => (
                            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                                <span className="w-32 text-xs font-bold text-slate-500">{formatWhen(r.takenAt)}</span>
                                <span className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-slate-800">
                                    {r.systolic !== null && <span className="flex items-center gap-2">{t('BP')} {r.systolic}/{r.diastolic} <ToneBadge tone={bpTone(r.systolic, r.diastolic)} /></span>}
                                    {r.heartRate !== null && <span className="flex items-center gap-2">{t('Heart rate')} {r.heartRate} <ToneBadge tone={heartTone(r.heartRate)} /></span>}
                                    {r.glucose !== null && <span className="flex items-center gap-2">{t('Sugar')} {r.glucose}{r.glucoseTiming ? ` (${t(TIMING_TEXT[r.glucoseTiming])})` : ''} <ToneBadge tone={sugarTone(r.glucose, r.glucoseTiming)} /></span>}
                                    {r.note && <span className="text-slate-500">{r.note}</span>}
                                </span>
                                <button type="button" onClick={() => remove(r.id)} aria-label={t('Delete')} className="p-2 text-slate-500 hover:text-red-600"><Trash2 size={16} /></button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <p className="slot-note text-left">{t('These labels use the usual ranges for adults at rest. They are only a guide. Please follow your doctor’s advice.')}</p>
        </div>
    );
};

export default MyVitals;
