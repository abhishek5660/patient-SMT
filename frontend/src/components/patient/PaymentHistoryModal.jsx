import { useState, useEffect } from 'react';
import axios from 'axios';
import { History, CheckCircle2, Clock, XCircle, Receipt } from 'lucide-react';
import Modal from '../ui/Modal';
import API_BASE_URL from '../../config';

const money = (value) => `$${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;

const STATUS = {
    completed: { label: 'Paid', icon: CheckCircle2, style: 'bg-emerald-50 text-emerald-600' },
    pending: { label: 'Not completed', icon: Clock, style: 'bg-amber-50 text-amber-600' },
    failed: { label: 'Failed', icon: XCircle, style: 'bg-rose-50 text-rose-600' },
    refunded: { label: 'Refunded', icon: Receipt, style: 'bg-slate-100 text-slate-600' },
};

// Online payments are stored as payment records. Amounts the hospital marked as
// paid at the desk only exist on the invoice, so they are listed from there.
const buildHistory = (payments, invoices) => {
    const covered = {};
    const online = payments.map((p) => {
        const invoiceId = p.invoice?._id;
        if (p.status === 'completed' && invoiceId) covered[invoiceId] = (covered[invoiceId] || 0) + p.amount;
        return {
            id: p._id,
            invoiceNumber: p.invoice?.invoiceNumber,
            amount: p.amount,
            status: p.status,
            method: p.method || 'Payment',
            date: p.paidAt || p.createdAt,
            dateLabel: '',
        };
    });

    const desk = invoices
        .map((inv) => ({ inv, amount: inv.paidAmount - (covered[inv._id] || 0) }))
        .filter(({ amount }) => amount > 0.005)
        .map(({ inv, amount }) => ({
            id: `invoice-${inv._id}`,
            invoiceNumber: inv.invoiceNumber,
            amount,
            status: 'completed',
            method: 'Recorded by hospital',
            date: inv.createdAt,
            dateLabel: 'Invoice dated ',
        }));

    return [...online, ...desk].sort((a, b) => new Date(b.date) - new Date(a.date));
};

const PaymentHistoryModal = ({ isOpen, onClose, invoices }) => {
    const [payments, setPayments] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!isOpen) return;
        const load = async () => {
            setLoading(true);
            setError('');
            try {
                const token = localStorage.getItem('token');
                const res = await axios.get(`${API_BASE_URL}/api/payments`, { headers: { Authorization: `Bearer ${token}` } });
                setPayments(res.data.data || []);
            } catch (err) {
                console.error(err);
                setError('Could not load your payments. Please try again.');
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [isOpen]);

    const history = buildHistory(payments, invoices);
    const totalPaid = history.filter((h) => h.status === 'completed').reduce((sum, h) => sum + h.amount, 0);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Payment History" subtitle={`Total paid: ${money(totalPaid)}`} icon={History}>
            {loading && <p className="py-10 text-center text-sm font-semibold text-slate-400">Loading payments...</p>}
            {!loading && error && <p className="py-10 text-center text-sm font-semibold text-rose-500">{error}</p>}
            {!loading && !error && history.length === 0 && (
                <p className="py-10 text-center text-sm font-semibold text-slate-400">No payments yet.</p>
            )}
            {!loading && !error && history.length > 0 && (
                <ul className="space-y-3">
                    {history.map((entry) => {
                        const status = STATUS[entry.status] || STATUS.pending;
                        return (
                            <li key={entry.id} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-100 p-4 transition-all hover:border-primary/30 hover:shadow-md">
                                <div className="flex items-center gap-4">
                                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${status.style}`}>
                                        <status.icon size={20} />
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-slate-800">{entry.invoiceNumber ? `#${entry.invoiceNumber}` : 'Payment'}</p>
                                        <p className="mt-0.5 text-xs font-medium text-slate-400">
                                            {entry.method} • {entry.dateLabel}{new Date(entry.date).toLocaleDateString()}
                                        </p>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <p className="text-base font-semibold text-slate-900">{money(entry.amount)}</p>
                                    <span className={`mt-1 inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${status.style}`}>{status.label}</span>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </Modal>
    );
};

export default PaymentHistoryModal;
