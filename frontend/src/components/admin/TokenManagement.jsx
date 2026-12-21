import { useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { MonitorPlay, Pause, PhoneCall, Play, Search, Ticket, UserPlus } from 'lucide-react';
import WalkInModal from './WalkInModal';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import API_BASE_URL from '../../config';
import { useAuth } from '../../context/AuthContext';
import { auth, useQueueData } from '../../live';
import Modal from '../ui/Modal';
import { PageSkeleton } from '../ui/Loaders';
import { ChartTooltip } from '../ui/Charts';
import { AXIS_TICK, BAR_CURSOR, CHART_COLORS, GRID_STROKE } from '../ui/chartTheme';
import { LiveDot, QueueMessage, StatTile, StatusPill, tokenLabel, visitDate, visitTime } from '../ui/queue';

const forInput = (value) => {
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const OPEN_STATES = ['waiting', 'called', 'serving'];

const EditForm = ({ item, doctors, onSave, busy }) => {
    const first = {
        appointmentDate: forInput(item.appointmentDate),
        doctorId: item.doctor?.id || '',
        reason: item.reason || '',
        notes: item.notes || '',
        tokenNumber: String(item.token ?? ''),
    };
    const [form, setForm] = useState({ ...first, newToken: false });
    const open = OPEN_STATES.includes(item.state);
    const change = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

    const submit = (e) => {
        e.preventDefault();
        // Only what was actually changed is sent
        const changes = {};
        Object.keys(first).forEach((key) => {
            if (form[key] !== first[key]) changes[key] = form[key];
        });
        if (changes.appointmentDate) changes.appointmentDate = new Date(changes.appointmentDate).toISOString();
        if (form.newToken) {
            changes.newToken = true;
            delete changes.tokenNumber;
        }
        if (!Object.keys(changes).length) {
            toast.info('Nothing was changed');
            return;
        }
        onSave(changes);
    };

    const label = 'mb-1 block text-xs font-bold text-slate-500';
    return (
        <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label><span className={label}>Date and time</span>
                    <input type="datetime-local" required disabled={!open} value={form.appointmentDate} onChange={change('appointmentDate')} className="input-field" />
                </label>
                <label><span className={label}>Doctor</span>
                    <select required disabled={!open} value={form.doctorId} onChange={change('doctorId')} className="input-field">
                        {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name}</option>)}
                    </select>
                </label>
                <label><span className={label}>Token number</span>
                    <input type="number" min="1" max="9999" disabled={form.newToken} value={form.tokenNumber} onChange={change('tokenNumber')} className="input-field" />
                </label>
                <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold text-slate-700">
                    <input type="checkbox" checked={form.newToken} onChange={change('newToken')} className="h-4 w-4" />
                    Generate a new token
                </label>
            </div>
            <label className="block"><span className={label}>Reason</span>
                <input type="text" required value={form.reason} onChange={change('reason')} className="input-field" />
            </label>
            <label className="block"><span className={label}>Notes</span>
                <textarea rows="2" value={form.notes} onChange={change('notes')} className="input-field" />
            </label>
            <p className="text-xs text-slate-500">A new day or doctor puts the patient in that queue with a new token, and the patient is notified.</p>
            <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? 'Saving...' : 'Save changes'}</button>
        </form>
    );
};

const ActivityLog = () => {
    const { data, loading } = useQueueData('/api/queue/admin/log');
    return (
        <section className="glass-card p-5 sm:p-6">
            <h2 className="mb-3 text-lg font-semibold text-slate-800">Activity log</h2>
            {loading && <p className="text-sm text-slate-500">Loading...</p>}
            {data?.length === 0 && <p className="text-sm text-slate-500">Changes to appointments and tokens are listed here.</p>}
            <ul className="custom-scrollbar max-h-80 divide-y divide-slate-100 overflow-y-auto">
                {data?.map((entry) => (
                    <li key={entry.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5 text-sm">
                        <span className="w-36 shrink-0 text-xs font-semibold text-slate-400">{new Date(entry.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                        <span className="min-w-0 flex-1 text-slate-700">
                            <strong>{entry.actorName}</strong> ({entry.actorRole}): {entry.action}
                            {entry.token ? ` · token ${tokenLabel(entry.token)}` : ''}
                            {entry.doctorName ? ` · Dr. ${entry.doctorName}` : ''}
                            {entry.detail ? <span className="text-slate-500"> · {entry.detail}</span> : null}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
};

const TokenManagement = () => {
    const { user } = useAuth();
    const [view, setView] = useState('today'); // 'today', 'upcoming' or a date
    const [doctor, setDoctor] = useState('');
    const [status, setStatus] = useState('all');
    const [typed, setTyped] = useState('');
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState(null);
    const [busy, setBusy] = useState(false);
    const [walkIn, setWalkIn] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setSearch(typed.trim()), 300);
        return () => clearTimeout(timer);
    }, [typed]);

    const query = new URLSearchParams({ status });
    if (view !== 'today') query.set('date', view);
    if (doctor) query.set('doctor', doctor);
    if (search) query.set('q', search);
    const { data, loading, error, reload } = useQueueData(`/api/queue/admin?${query}`);

    const send = async (method, path, body, message) => {
        setBusy(true);
        try {
            await axios[method](`${API_BASE_URL}/api/queue/${path}`, body, auth());
            toast.success(message);
            return true;
        } catch (err) {
            toast.error(err.response?.data?.message || 'Could not make the change');
            return false;
        } finally {
            await reload();
            setBusy(false);
        }
    };
    const act = (item, action, message, question) => {
        if (question && !window.confirm(question)) return;
        send('post', `appointments/${item.id}/${action}`, {}, message);
    };

    if (loading) return <PageSkeleton />;
    if (!data) return <QueueMessage title="Could not load the token queue" text="Check your connection and try again." onRetry={reload} />;

    const { stats } = data;
    const showingToday = view === 'today' || view === data.today;
    const queues = view === 'upcoming' ? [] : data.queues.filter((q) => !doctor || q.doctor.id === doctor);
    const chart = data.queues.map((q) => ({
        name: `Dr. ${q.doctor.name.split(' ')[0]}`,
        waiting: q.waiting,
        inside: q.current ? 1 : 0,
        completed: q.completed,
        missed: q.noShow + q.cancelled,
    }));

    // Front-desk staff run the queue; starting and finishing a consultation stays with doctors and admins
    const clinical = user?.role !== 'receptionist';
    const button = 'btn-outline !px-2.5 !py-1 text-xs disabled:opacity-50';
    const actions = (item) => {
        const today = item.day === data.today;
        const open = OPEN_STATES.includes(item.state);
        const due = open && item.day <= data.today;
        const name = `token ${tokenLabel(item.token)} (${item.patient.name})`;
        return (
            <div className="flex flex-wrap justify-end gap-1.5">
                {clinical && today && item.state === 'called' && <button type="button" disabled={busy} className={button} onClick={() => act(item, 'start', 'Consultation started')}>Start</button>}
                {today && ['waiting', 'called', 'no_show'].includes(item.state) && <button type="button" disabled={busy} className={button} onClick={() => act(item, 'recall', 'Patient recalled')}>{item.state === 'waiting' ? 'Call now' : 'Recall'}</button>}
                {clinical && due && <button type="button" disabled={busy} className={button} onClick={() => act(item, 'complete', 'Marked as completed', `Mark ${name} as completed?`)}>Complete</button>}
                {due && <button type="button" disabled={busy} className={button} onClick={() => act(item, 'absent', 'Marked as no-show', `Mark ${name} as no-show?`)}>No-show</button>}
                {today && ['waiting', 'called'].includes(item.state) && <button type="button" disabled={busy} className={button} onClick={() => act(item, 'skip', 'Moved to the end of the queue')}>Skip</button>}
                <button type="button" disabled={busy} className={button} onClick={() => setEditing(item)}>Edit</button>
                {open && <button type="button" disabled={busy} className={`${button} !text-red-600`} onClick={() => act(item, 'cancel', 'Appointment cancelled', `Cancel the appointment for ${name}?`)}>Cancel</button>}
            </div>
        );
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                    <h2 className="text-3xl font-semibold tracking-tight text-slate-800">Token Management</h2>
                    <p className="mt-1 font-medium text-slate-500">Live queues for every doctor.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <LiveDot />
                    <a href="/display" target="_blank" rel="noreferrer" className="btn-outline flex items-center gap-2 !px-3 !py-2 text-sm"><MonitorPlay size={16} /> Waiting room screen</a>
                    <button type="button" onClick={() => setWalkIn(true)} className="btn-primary flex items-center gap-2 !px-4 !py-2 text-sm"><UserPlus size={16} /> Walk-in token</button>
                </div>
            </div>
            <WalkInModal isOpen={walkIn} onClose={() => setWalkIn(false)} doctors={data.doctors} onDone={reload} />
            {error && <p className="text-sm font-semibold text-red-600">Connection problem. Showing the last known queue.</p>}

            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                <StatTile label="Appointments today" value={stats.total} />
                <StatTile label="Waiting" value={stats.waiting} accent />
                <StatTile label="In consultation" value={stats.inProgress} />
                <StatTile label="Completed" value={stats.completed} />
                <StatTile label="Cancelled" value={stats.cancelled} />
                <StatTile label="No-show" value={stats.noShow} />
                <StatTile label="Average wait" value={stats.averageWait === null ? '—' : `${stats.averageWait} min`} hint="Past booked time" />
                <StatTile label="Upcoming" value={stats.upcoming} hint="Later days" />
            </div>

            {queues.length > 0 && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                    {queues.map((q) => (
                        <section key={q.doctor.id} className="glass-card space-y-4 p-5">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <h3 className="truncate font-semibold text-slate-800">Dr. {q.doctor.name}</h3>
                                    <p className="truncate text-xs font-medium text-slate-500">{q.doctor.specialization}</p>
                                </div>
                                {q.paused && <span className="badge badge-warning">Paused</span>}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div className="bg-slate-900 p-3 text-white">
                                    <p className="text-[11px] font-bold opacity-70">Current</p>
                                    <p className="text-3xl font-semibold tabular-nums text-blue-500">{tokenLabel(q.current?.token)}</p>
                                    <p className="truncate text-xs opacity-80">{q.current?.patient.name || 'No one inside'}</p>
                                </div>
                                <div className="border border-slate-200 p-3">
                                    <p className="text-[11px] font-bold text-slate-500">Next</p>
                                    <p className="text-3xl font-semibold tabular-nums text-slate-800">{tokenLabel(q.next?.token)}</p>
                                    <p className="truncate text-xs text-slate-500">{q.next?.patient.name || 'No one waiting'}</p>
                                </div>
                            </div>
                            <p className="text-xs font-semibold text-slate-500">{q.waiting} waiting · {q.completed} completed · {q.noShow} no-show · {q.cancelled} cancelled</p>
                            {showingToday && (
                                <div className="flex gap-2">
                                    <button type="button" disabled={busy || q.paused || Boolean(q.current) || !q.next} onClick={() => send('post', 'call-next', { doctorId: q.doctor.id }, 'Patient called')} className="btn-primary flex flex-1 items-center justify-center gap-2 !px-3 !py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50">
                                        <PhoneCall size={16} /> Call next
                                    </button>
                                    <button type="button" disabled={busy} onClick={() => send('post', 'pause', { doctorId: q.doctor.id, paused: !q.paused }, q.paused ? 'Queue resumed' : 'Queue paused')} className="btn-outline flex items-center gap-2 !px-3 !py-2 text-sm">
                                        {q.paused ? <><Play size={16} /> Resume</> : <><Pause size={16} /> Pause</>}
                                    </button>
                                </div>
                            )}
                        </section>
                    ))}
                </div>
            )}

            {showingToday && chart.length > 0 && (
                <section className="glass-card p-5 sm:p-6">
                    <h2 className="mb-3 text-lg font-semibold text-slate-800">Doctor-wise queue today</h2>
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chart} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                                <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                                <XAxis dataKey="name" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                                <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                                <Tooltip cursor={BAR_CURSOR} content={<ChartTooltip />} />
                                <Legend iconType="square" wrapperStyle={{ fontSize: 12, fontWeight: 600 }} />
                                <Bar stackId="q" dataKey="waiting" name="Waiting" fill={CHART_COLORS.iris} maxBarSize={48} />
                                <Bar stackId="q" dataKey="inside" name="In consultation" fill={CHART_COLORS.orchid} maxBarSize={48} />
                                <Bar stackId="q" dataKey="completed" name="Completed" fill={CHART_COLORS.mint} maxBarSize={48} />
                                <Bar stackId="q" dataKey="missed" name="No-show or cancelled" fill={CHART_COLORS.coral} maxBarSize={48} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </section>
            )}

            <section className="space-y-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
                    <div className="flex flex-wrap gap-2">
                        {['today', 'upcoming'].map((name) => (
                            <button key={name} type="button" onClick={() => setView(name)} className={`${view === name ? 'btn-primary' : 'btn-outline'} !px-4 !py-2 text-sm capitalize`}>{name}</button>
                        ))}
                        <input type="date" aria-label="Date" value={view === 'upcoming' ? '' : view === 'today' ? data.today : view} onChange={(e) => setView(e.target.value || 'today')} className="input-field !w-auto" />
                    </div>
                    <select aria-label="Doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)} className="input-field lg:!w-52">
                        <option value="">All doctors</option>
                        {data.doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name}</option>)}
                    </select>
                    <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="input-field lg:!w-48">
                        <option value="all">All status</option>
                        <option value="waiting">Waiting</option>
                        <option value="called">Called</option>
                        <option value="serving">In consultation</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="no_show">No-show</option>
                    </select>
                    <div className="relative flex-1 lg:min-w-[220px]">
                        <Search size={18} className="absolute left-4 top-3 text-slate-400" />
                        <input type="search" aria-label="Search" placeholder="Name, token or appointment ID" value={typed} onChange={(e) => setTyped(e.target.value)} className="input-field !pl-11" />
                    </div>
                </div>

                {data.items.length === 0 ? (
                    <QueueMessage title="No appointments match" text="Try another day, doctor or search." />
                ) : (
                    <div className="glass-card overflow-x-auto">
                        <table className="rtable w-full min-w-[860px] text-left text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-500">
                                <tr>
                                    <th className="px-4 py-4">Token</th>
                                    <th className="px-4 py-4">Patient</th>
                                    <th className="px-4 py-4">Doctor</th>
                                    <th className="px-4 py-4">Date & time</th>
                                    <th className="px-4 py-4">Status</th>
                                    <th className="px-4 py-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {data.items.map((item) => (
                                    <tr key={item.id} className="transition-colors hover:bg-blue-50/40">
                                        <td className="px-4 py-3 text-lg font-semibold tabular-nums text-slate-800">{tokenLabel(item.token)}</td>
                                        <td className="px-4 py-3">
                                            <p className="font-semibold text-slate-800">{item.patient.name}</p>
                                            <p className="text-xs text-slate-400">ID {String(item.id).slice(-6).toUpperCase()}</p>
                                        </td>
                                        <td className="px-4 py-3 text-slate-600">Dr. {item.doctor?.name || 'Removed'}</td>
                                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{visitDate(item.appointmentDate)}<br />{visitTime(item.appointmentDate)}</td>
                                        <td className="px-4 py-3"><StatusPill status={item.state} />{item.skipped && item.state === 'waiting' && <p className="mt-1 text-xs font-bold text-slate-400">Skipped</p>}</td>
                                        <td className="px-4 py-3">{actions(item)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <ActivityLog />

            <Modal isOpen={Boolean(editing)} onClose={() => setEditing(null)} title="Edit appointment" subtitle={editing ? `${editing.patient.name} · token ${tokenLabel(editing.token)}` : ''} icon={Ticket}>
                {editing && (
                    <EditForm
                        key={editing.id}
                        item={editing}
                        doctors={data.doctors}
                        busy={busy}
                        onSave={async (changes) => {
                            if (await send('put', `appointments/${editing.id}`, changes, 'Appointment updated')) setEditing(null);
                        }}
                    />
                )}
            </Modal>
        </div>
    );
};

export default TokenManagement;
