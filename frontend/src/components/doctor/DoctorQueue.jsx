import { useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { PhoneCall, UserRound } from 'lucide-react';
import API_BASE_URL from '../../config';
import { auth, useQueueData } from '../../live';
import Modal from '../ui/Modal';
import JoinVideo from '../ui/JoinVideo';
import VisitSummary from './VisitSummary';
import { PageSkeleton } from '../ui/Loaders';
import { LiveDot, QueueMessage, StatTile, StatusPill, tokenLabel, visitDate, visitTime, waitText } from '../ui/queue';

const about = (patient) => [patient.age && `${patient.age} yrs`, patient.gender, patient.phone].filter(Boolean).join(' · ') || 'No extra details';

const DoctorQueue = () => {
    const [date, setDate] = useState('');
    const [busy, setBusy] = useState(false);
    const [details, setDetails] = useState(null);
    const { data, loading, error, reload } = useQueueData(`/api/queue/doctor${date ? `?date=${date}` : ''}`);

    const send = async (path, message) => {
        setBusy(true);
        try {
            await axios.post(`${API_BASE_URL}/api/queue/${path}`, {}, auth());
            toast.success(message);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Could not update the queue');
        } finally {
            await reload();
            setBusy(false);
        }
    };
    const act = (item, action, message) => send(`appointments/${item.id}/${action}`, message);

    if (loading) return <PageSkeleton />;
    if (!data) return <QueueMessage title="Could not load the queue" text="Check your connection and try again." onRetry={reload} />;

    const isToday = data.day === data.today;
    const { current, next } = data;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-semibold tracking-tight text-slate-800 sm:text-4xl">Token Queue</h1>
                    <p className="mt-1 font-medium text-slate-500">{isToday ? 'Today’s patients, in calling order.' : 'Patients booked for the chosen day.'}</p>
                </div>
                <div className="flex items-center gap-4">
                    <LiveDot />
                    <label className="text-xs font-bold text-slate-500">
                        <span className="sr-only">Queue date</span>
                        <input type="date" value={date || data.today} onChange={(e) => setDate(e.target.value === data.today ? '' : e.target.value)} className="input-field" />
                    </label>
                </div>
            </div>

            {error && <p className="text-sm font-semibold text-red-600">Connection problem. Showing the last known queue.</p>}
            {data.paused && <p role="status" className="border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-sm font-semibold text-slate-800">The front desk has paused this queue.</p>}

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatTile label="Active token" value={tokenLabel(current?.token)} hint={current?.patient.name || 'No one is with you'} accent />
                <StatTile label="Next patient" value={tokenLabel(next?.token)} hint={next?.patient.name || 'No one waiting'} />
                <StatTile label="Total waiting" value={data.waiting} hint={`About ${data.averageMinutes} min per visit`} />
                <StatTile label="Completed" value={data.completed} hint={`${data.noShow} no-show`} />
            </div>

            {isToday && (
                <section className="glass-card flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center">
                    {current ? (
                        <>
                            <span className="flex h-24 w-28 shrink-0 items-center justify-center bg-slate-900 text-4xl font-semibold tabular-nums text-blue-500">{tokenLabel(current.token)}</span>
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-3">
                                    <h2 className="text-xl font-semibold text-slate-800">{current.patient.name}</h2>
                                    <StatusPill status={current.state} />
                                </div>
                                <p className="mt-1 text-sm text-slate-500">{about(current.patient)}</p>
                                <p className="mt-1 text-sm text-slate-600">{current.reason}</p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {current.mode === 'video' && <JoinVideo appointmentId={current.id} />}
                                {current.state === 'called' && <button type="button" disabled={busy} onClick={() => act(current, 'start', 'Consultation started')} className="btn-primary">Start consultation</button>}
                                <button type="button" disabled={busy} onClick={() => act(current, 'complete', 'Marked as completed')} className={current.state === 'serving' ? 'btn-primary' : 'btn-outline'}>Mark completed</button>
                                <button type="button" disabled={busy} onClick={() => act(current, 'absent', 'Marked as absent')} className="btn-outline">Absent</button>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="min-w-0 flex-1">
                                <h2 className="text-xl font-semibold text-slate-800">{next ? `Token ${tokenLabel(next.token)} is next` : 'No one is waiting'}</h2>
                                <p className="mt-1 text-sm text-slate-500">{next ? `${next.patient.name} · booked for ${visitTime(next.appointmentDate)}` : 'New bookings appear here by themselves.'}</p>
                            </div>
                            <button type="button" disabled={busy || !next || data.paused} onClick={() => send('call-next', 'Patient called')} className="btn-primary flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50">
                                <PhoneCall size={18} /> Call next token
                            </button>
                        </>
                    )}
                </section>
            )}

            {isToday && (current || next) && (
                <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-500">{current ? 'About the patient with you' : 'About the next patient'}</p>
                    <VisitSummary key={(current || next).id} appointmentId={(current || next).id} />
                </div>
            )}

            {data.items.length === 0 ? (
                <QueueMessage title="No appointments for this day" />
            ) : (
                <div className="glass-card overflow-x-auto">
                    <table className="rtable w-full min-w-[640px] text-left text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-500">
                            <tr>
                                <th className="px-5 py-4">Token</th>
                                <th className="px-5 py-4">Patient</th>
                                <th className="px-5 py-4">Time</th>
                                <th className="px-5 py-4">Status</th>
                                <th className="px-5 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {data.items.map((item) => (
                                <tr key={item.id} className={`transition-colors hover:bg-blue-50/40 ${item.id === current?.id ? 'bg-blue-50' : ''}`}>
                                    <td className="px-5 py-3 text-lg font-semibold tabular-nums text-slate-800">{tokenLabel(item.token)}</td>
                                    <td className="px-5 py-3">
                                        <p className="font-semibold text-slate-800">{item.patient.name}{item.mode === 'video' && <span className="badge badge-primary ml-2">Video</span>}</p>
                                        <p className="max-w-xs truncate text-xs text-slate-500">{item.reason}</p>
                                    </td>
                                    <td className="px-5 py-3 text-slate-600">
                                        {visitTime(item.appointmentDate)}
                                        {item.state === 'waiting' && isToday && <p className="text-xs text-slate-400">{waitText(item.waitMinutes)}</p>}
                                    </td>
                                    <td className="px-5 py-3"><StatusPill status={item.state} />{item.skipped && item.state === 'waiting' && <span className="ml-2 text-xs font-bold text-slate-400">Skipped</span>}</td>
                                    <td className="px-5 py-3">
                                        <div className="flex justify-end gap-2">
                                            <button type="button" onClick={() => setDetails(item)} className="btn-outline !px-3 !py-1.5 text-xs">Details</button>
                                            {isToday && item.state === 'waiting' && (
                                                <button type="button" disabled={busy} onClick={() => window.confirm(`Mark token ${tokenLabel(item.token)} as absent?`) && act(item, 'absent', 'Marked as absent')} className="btn-outline !px-3 !py-1.5 text-xs">Absent</button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <Modal isOpen={Boolean(details)} onClose={() => setDetails(null)} title={details?.patient.name || ''} subtitle={details ? `Token ${tokenLabel(details.token)}` : ''} icon={UserRound}>
                {details && (
                    <dl className="grid grid-cols-2 gap-4 text-sm">
                        {[
                            ['Age', details.patient.age || 'Not given'],
                            ['Gender', details.patient.gender || 'Not given'],
                            ['Phone', details.patient.phone || 'Not given'],
                            ['Appointment', `${visitDate(details.appointmentDate)}, ${visitTime(details.appointmentDate)}`],
                            ['Reason', details.reason],
                            ['Notes', details.notes || 'None'],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <dt className="text-xs font-bold text-slate-400">{label}</dt>
                                <dd className="break-words font-semibold text-slate-800">{value}</dd>
                            </div>
                        ))}
                    </dl>
                )}
                {details && <div className="mt-5"><VisitSummary key={details.id} appointmentId={details.id} /></div>}
            </Modal>
        </div>
    );
};

export default DoctorQueue;
