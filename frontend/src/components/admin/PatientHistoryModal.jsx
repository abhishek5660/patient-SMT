import { useState, useEffect } from 'react';
import axios from 'axios';
import { History, Calendar, Pill, Stethoscope, FileText, Receipt, ExternalLink } from 'lucide-react';
import Modal from '../ui/Modal';
import API_BASE_URL from '../../config';

const day = (value) => (value ? new Date(value).toLocaleDateString() : '--');
const byDoctor = (doctor) => (doctor?.name ? `Dr. ${doctor.name}` : 'Doctor not recorded');
const fileLink = (path) => `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;

const SECTIONS = [
    {
        key: 'appointments', label: 'Appointments', icon: Calendar,
        row: (a) => ({ title: a.reason, detail: `${byDoctor(a.doctor)} • ${day(a.appointmentDate)}`, tag: a.status }),
    },
    {
        key: 'prescriptions', label: 'Prescriptions', icon: Pill,
        row: (p) => ({ title: p.medicines.map((m) => `${m.name} (${m.dosage})`).join(', ') || 'Prescription', detail: `${byDoctor(p.doctor)} • ${day(p.date)}` }),
    },
    {
        key: 'records', label: 'Medical Records', icon: Stethoscope,
        row: (r) => ({ title: r.diagnosis, detail: `${byDoctor(r.doctor)} • ${day(r.createdAt)}` }),
    },
    {
        key: 'reports', label: 'Reports', icon: FileText,
        row: (r) => ({ title: r.title, detail: `${r.reportType || 'Report'} • ${day(r.uploadedAt)}`, link: r.fileUrl }),
    },
    {
        key: 'invoices', label: 'Invoices', icon: Receipt,
        row: (i) => ({ title: `#${i.invoiceNumber}`, detail: `$${i.totalAmount.toLocaleString()} • ${day(i.createdAt)}`, tag: i.status }),
    },
];

const PatientHistoryModal = ({ patient, isOpen, onClose }) => {
    const [history, setHistory] = useState(null);
    const [failed, setFailed] = useState(false);
    const [active, setActive] = useState('appointments');

    useEffect(() => {
        if (!isOpen || !patient) return;
        setHistory(null);
        setFailed(false);
        setActive('appointments');
        const token = localStorage.getItem('token');
        axios.get(`${API_BASE_URL}/api/admin/patients/${patient._id}/history`, { headers: { Authorization: `Bearer ${token}` } })
            .then((res) => setHistory(res.data.data))
            .catch(() => setFailed(true));
    }, [isOpen, patient]);

    const section = SECTIONS.find((s) => s.key === active);
    const items = history?.[active] || [];

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Full History" subtitle={patient?.name} icon={History} width="max-w-2xl">
            <div className="mb-5 flex flex-wrap gap-2">
                {SECTIONS.map((s) => (
                    <button
                        key={s.key}
                        type="button"
                        onClick={() => setActive(s.key)}
                        className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${active === s.key ? 'bg-brand text-white shadow-md' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'}`}
                    >
                        <s.icon size={14} /> {s.label}
                        {history && <span className="opacity-70">{history[s.key].length}</span>}
                    </button>
                ))}
            </div>

            {failed && <p className="py-10 text-center text-sm font-semibold text-rose-500">Could not load the history.</p>}
            {!failed && !history && <p className="py-10 text-center text-sm font-semibold text-slate-400">Loading history...</p>}
            {history && items.length === 0 && (
                <p className="py-10 text-center text-sm font-semibold text-slate-400">No {section.label.toLowerCase()} yet.</p>
            )}
            {history && items.length > 0 && (
                <ul className="space-y-3">
                    {items.map((item) => {
                        const row = section.row(item);
                        return (
                            <li key={item._id} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-100 p-4 transition-all hover:border-primary/30 hover:shadow-md">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-slate-800">{row.title}</p>
                                    <p className="mt-0.5 text-xs font-medium text-slate-400">{row.detail}</p>
                                </div>
                                {row.tag && <span className="badge badge-primary shrink-0 capitalize">{row.tag}</span>}
                                {row.link && (
                                    <a href={fileLink(row.link)} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1.5 text-xs font-bold text-primary hover:text-primary-dark">
                                        Open <ExternalLink size={14} />
                                    </a>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </Modal>
    );
};

export default PatientHistoryModal;
