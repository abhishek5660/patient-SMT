import { useEffect, useState } from 'react';
import axios from 'axios';
import { AlertTriangle, Pill } from 'lucide-react';
import API_BASE_URL from '../../config';
import { auth } from '../../live';
import { TONE_CLASS, TONE_TEXT, bpTone, formatWhen, heartTone, sugarTone, TIMING_TEXT } from '../ui/vitals';

const Badge = ({ tone }) => (tone ? <span className={`ml-2 border px-1.5 py-0.5 text-[10px] font-bold ${TONE_CLASS[tone]}`}>{TONE_TEXT[tone]}</span> : null);

const Tile = ({ label, value, unit, tone, sub }) => (
    <div className="border border-slate-100 bg-slate-50 p-3">
        <p className="text-[11px] font-bold text-slate-500">{label}</p>
        {value ? (
            <>
                <p className="mt-1 text-lg font-semibold tabular-nums text-slate-800">{value} <span className="text-xs font-medium text-slate-500">{unit}</span><Badge tone={tone} /></p>
                {sub && <p className="mt-1 text-[11px] text-slate-500">{sub}</p>}
            </>
        ) : <p className="mt-1 text-sm text-slate-400">No reading</p>}
    </div>
);

// What the doctor should know before the visit, from what the patient wrote down
const VisitSummary = ({ appointmentId }) => {
    const [state, setState] = useState({ loading: true });

    useEffect(() => {
        let cancelled = false;
        axios.get(`${API_BASE_URL}/api/queue/appointments/${appointmentId}/summary`, auth())
            .then((res) => { if (!cancelled) setState({ data: res.data.data }); })
            .catch((error) => { if (!cancelled) setState({ error: error.response?.status === 404 ? 'No health summary for this visit.' : (error.response?.data?.message || 'Could not load the health summary') }); });
        return () => { cancelled = true; };
    }, [appointmentId]);

    if (state.loading) return <p className="text-sm text-slate-400">Loading health summary…</p>;
    if (state.error) return <p className="text-sm text-slate-500">{state.error}</p>;

    const { data } = state;
    const { summary } = data.vitals;
    const bp = summary.bloodPressure.latest;
    const hr = summary.heartRate.latest;
    const gl = summary.glucose.latest;

    return (
        <section className="space-y-3 border border-slate-200 bg-white p-4" aria-label="Health summary">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-800">Health summary</h3>
                <span className="text-[11px] text-slate-400">Written down by the patient · last {data.days} days</span>
            </div>

            {(data.patient.allergies || data.patient.conditions) && (
                <div className="space-y-1 border-l-4 border-red-500 bg-red-50 px-3 py-2 text-sm">
                    {data.patient.allergies && <p className="flex items-start gap-2 font-semibold text-red-700"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> Allergies: {data.patient.allergies}</p>}
                    {data.patient.conditions && <p className="text-slate-700">Conditions: {data.patient.conditions}</p>}
                </div>
            )}

            {summary.count === 0 ? (
                <p className="text-sm text-slate-500">No readings in the last {data.days} days.</p>
            ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Tile label="Blood pressure" value={bp && `${bp.systolic}/${bp.diastolic}`} unit="mmHg" tone={bp && bpTone(bp.systolic, bp.diastolic)}
                        sub={summary.bloodPressure.avgSystolic ? `Average ${summary.bloodPressure.avgSystolic}/${summary.bloodPressure.avgDiastolic} · ${formatWhen(bp.takenAt)}` : null} />
                    <Tile label="Heart rate" value={hr && hr.value} unit="per min" tone={hr && heartTone(hr.value)}
                        sub={summary.heartRate.avg ? `Average ${summary.heartRate.avg} · ${formatWhen(hr.takenAt)}` : null} />
                    <Tile label="Blood sugar" value={gl && gl.value} unit="mg/dL" tone={gl && sugarTone(gl.value, gl.timing)}
                        sub={gl ? `${gl.timing ? `${TIMING_TEXT[gl.timing]} · ` : ''}Average ${summary.glucose.avg} · ${formatWhen(gl.takenAt)}` : null} />
                </div>
            )}

            {data.medicines.length > 0 && (
                <div>
                    <p className="mb-1 flex items-center gap-2 text-[11px] font-bold text-slate-500"><Pill size={12} /> Recent prescriptions</p>
                    <ul className="space-y-0.5 text-sm text-slate-700">
                        {data.medicines.map((m, idx) => (
                            <li key={idx}><span className="font-semibold">{m.name}</span> {m.dosage} · {m.frequency} · {m.duration}</li>
                        ))}
                    </ul>
                </div>
            )}
            <p className="text-[11px] text-slate-400">These are the patient’s own entries and have not been checked. Ranges are general adult guides, not a diagnosis.</p>
        </section>
    );
};

export default VisitSummary;
