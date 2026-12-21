import { useRef, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Printer } from 'lucide-react';
import API_BASE_URL from '../../config';
import { auth } from '../../live';
import Modal from '../ui/Modal';
import { printCard } from '../ui/print';

const EMPTY = { name: '', phone: '', age: '', gender: '', doctorId: '', reason: '' };
const label = 'mb-1 block text-xs font-bold text-slate-500';

// Reception gives a token at the counter and prints the slip
const WalkInModal = ({ isOpen, onClose, doctors, onDone }) => {
    const [form, setForm] = useState(EMPTY);
    const [slip, setSlip] = useState(null);
    const [busy, setBusy] = useState(false);
    const slipRef = useRef(null);

    const close = () => {
        setForm(EMPTY);
        setSlip(null);
        onClose();
    };
    const change = (key) => (e) => setForm({ ...form, [key]: e.target.value });

    const submit = async (event) => {
        event.preventDefault();
        setBusy(true);
        try {
            const { data } = await axios.post(`${API_BASE_URL}/api/reception/walk-in`, form, auth());
            setSlip(data.data);
            if (data.data.repeat) toast.info('This patient already has a token with this doctor today');
            onDone();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not give a token');
        } finally {
            setBusy(false);
        }
    };

    const next = () => {
        setForm({ ...EMPTY, doctorId: form.doctorId });
        setSlip(null);
    };

    return (
        <Modal isOpen={isOpen} onClose={close} title="Walk-in token" subtitle="For a patient at the counter" width="max-w-md">
            {slip ? (
                <div className="space-y-4">
                    <div ref={slipRef} className="mx-auto max-w-xs border-2 border-slate-900 bg-white p-4 text-center">
                        <p className="font-bold text-slate-900">MedCare</p>
                        <p className="text-xs font-semibold text-slate-500">Token number</p>
                        <p className="text-6xl font-bold tabular-nums text-slate-900">{slip.token}</p>
                        <p className="font-semibold text-slate-900">{slip.patient}</p>
                        <p className="text-sm text-slate-700">Dr. {slip.doctor}{slip.specialization ? ` · ${slip.specialization}` : ''}</p>
                        <p className="text-sm text-slate-700">{new Date(slip.time).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                            {slip.ahead} ahead of you{slip.waitMinutes !== null ? ` · about ${slip.waitMinutes} min` : ''}
                        </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => printCard(slipRef.current)} className="btn-primary flex items-center justify-center gap-2"><Printer size={16} /> Print slip</button>
                        <button type="button" onClick={next} className="btn-outline">Next patient</button>
                    </div>
                </div>
            ) : (
                <form onSubmit={submit} className="space-y-3">
                    <label className="block"><span className={label}>Patient name</span>
                        <input value={form.name} onChange={change('name')} required maxLength={80} className="input-field w-full" />
                    </label>
                    <label className="block"><span className={label}>Mobile number (optional, for SMS alerts)</span>
                        <input type="tel" inputMode="numeric" value={form.phone} onChange={change('phone')} maxLength={15} className="input-field w-full" />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                        <label className="block"><span className={label}>Age</span>
                            <input type="number" min="0" max="120" value={form.age} onChange={change('age')} className="input-field w-full" />
                        </label>
                        <label className="block"><span className={label}>Gender</span>
                            <select value={form.gender} onChange={change('gender')} className="input-field w-full">
                                <option value="">Select</option>
                                <option>Male</option>
                                <option>Female</option>
                                <option>Other</option>
                            </select>
                        </label>
                    </div>
                    <label className="block"><span className={label}>Doctor</span>
                        <select value={form.doctorId} onChange={change('doctorId')} required className="input-field w-full">
                            <option value="">Choose a doctor</option>
                            {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name}</option>)}
                        </select>
                    </label>
                    <label className="block"><span className={label}>Reason (optional)</span>
                        <input value={form.reason} onChange={change('reason')} maxLength={300} className="input-field w-full" />
                    </label>
                    <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? 'Please wait...' : 'Give token'}</button>
                </form>
            )}
        </Modal>
    );
};

export default WalkInModal;
