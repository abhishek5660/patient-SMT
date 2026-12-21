import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
    FileText, Download, Pill, Calendar, Search,
    User, Clipboard, Clock, CheckCircle2, Bell, BellOff, Languages, Volume2, VolumeX, RefreshCw
} from 'lucide-react';
import { toast } from 'react-toastify';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import API_BASE_URL from '../../config';
import { useT, uiLocale } from '../../i18n/LanguageContext';
import { clock } from '../../i18n/format';
import { drawQr } from '../ui/qr';
import { explainMedicine } from '../ui/explain';
import { canSpeak, hasHindiVoice, onVoicesChange, speakLines, stopSpeaking } from '../ui/announce';

const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const shortDate = (value) => new Date(value).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
const today = () => new Intl.DateTimeFormat('en-CA').format(new Date());
const addDays = (day, count) => new Date(Date.parse(`${day}T00:00:00Z`) + count * 86400000).toISOString().slice(0, 10);

const MyPrescriptions = () => {
    const { t } = useT();
    const [prescriptions, setPrescriptions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [explained, setExplained] = useState({}); // prescription id -> panel open
    const [reading, setReading] = useState(null); // `${id}:${lang}` while being read aloud
    const [hindiVoice, setHindiVoice] = useState(() => hasHindiVoice());
    const [asked, setAsked] = useState({}); // prescription id -> refill asked
    const [asking, setAsking] = useState(null);

    useEffect(() => {
        const update = () => setHindiVoice(hasHindiVoice());
        update();
        const off = onVoicesChange(update);
        return () => { off(); stopSpeaking(); };
    }, []);

    // Reads the explanation of every medicine in one prescription, in one language
    const listen = useCallback((script, lang) => {
        const key = `${script._id}:${lang}`;
        if (reading === key) { stopSpeaking(); setReading(null); return; }
        const lines = script.medicines.map((med) => `${med.name}. ${explainMedicine(med)[lang]}`);
        if (speakLines(lines, lang, () => setReading(null))) setReading(key);
    }, [reading]);

    const askRefill = async (script) => {
        setAsking(script._id);
        try {
            await axios.post(`${API_BASE_URL}/api/prescriptions/${script._id}/refill`, {}, auth());
            setAsked((list) => ({ ...list, [script._id]: true }));
            toast.success(t('Your doctor has been told'));
        } catch (error) {
            const message = error.response?.data?.message;
            if (error.response?.status === 429) setAsked((list) => ({ ...list, [script._id]: true }));
            toast.error(message ? t(message) : t('Operation failed'));
        } finally {
            setAsking(null);
        }
    };

    useEffect(() => {
        const fetchPrescriptions = async () => {
            try {
                const res = await axios.get(`${API_BASE_URL}/api/prescriptions`, auth());
                setPrescriptions(res.data.data || []);
            } catch (error) {
                console.error(error);
                toast.error(t('Failed to load prescriptions'));
            } finally {
                setLoading(false);
            }
        };
        fetchPrescriptions();
    }, [t]);

    const setReminders = async (script, on) => {
        try {
            await axios.put(`${API_BASE_URL}/api/prescriptions/${script._id}/reminders`, { on }, auth());
            setPrescriptions((list) => list.map((p) => (p._id === script._id ? { ...p, reminders: on } : p)));
            toast.success(on ? t('Medicine reminders are on') : t('Medicine reminders are off'));
        } catch (error) {
            toast.error(error.response?.data?.message || t('Operation failed'));
        }
    };

    // The printed copy stays in English, which pharmacists expect
    const downloadPDF = (script) => {
        try {
            const doc = new jsPDF();

            // Header Color & Branding
            doc.setFillColor(59, 130, 246); // Primary Blue
            doc.rect(0, 0, 210, 40, 'F');

            doc.setTextColor(255, 255, 255);
            doc.setFontSize(24);
            doc.text('MEDICAL PRESCRIPTION', 105, 20, { align: 'center' });

            doc.setFontSize(10);
            doc.text('HealthCare Portal - Digital Prescription System', 105, 30, { align: 'center' });

            // Doctor & Patient Info
            doc.setTextColor(0, 0, 0);
            doc.setFontSize(12);
            doc.setFont('helvetica', 'bold');
            doc.text('DOCTOR DETAILS', 15, 55);
            doc.setFont('helvetica', 'normal');
            doc.text(`Dr. ${script.doctor?.name || 'N/A'}`, 15, 62);
            doc.setFontSize(10);
            doc.text(`${script.doctor?.specialization || 'General Physician'}`, 15, 67);

            doc.setFontSize(12);
            doc.setFont('helvetica', 'bold');
            doc.text('PRESCRIPTION DATE', 140, 55);
            doc.setFont('helvetica', 'normal');
            doc.text(`${new Date(script.date).toLocaleDateString()}`, 140, 62);
            if (script.followUpDate) {
                doc.setFontSize(10);
                doc.text(`Follow-up: ${new Date(`${script.followUpDate}T00:00:00`).toLocaleDateString()}`, 140, 68);
            }

            // Medicine Table
            const tableData = script.medicines.map(med => [
                med.name,
                med.dosage,
                med.frequency,
                med.duration
            ]);

            autoTable(doc, {
                startY: 80,
                head: [['Medicine Name', 'Dosage', 'Frequency', 'Duration']],
                body: tableData,
                headStyles: { fillColor: [59, 130, 246] },
                alternateRowStyles: { fillColor: [240, 248, 255] },
            });

            // Notes
            if (script.notes) {
                const finalY = doc.lastAutoTable.finalY + 15;
                doc.setFont('helvetica', 'bold');
                doc.text('DOCTOR NOTES:', 15, finalY);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(10);
                doc.text(script.notes, 15, finalY + 7, { maxWidth: 180 });
            }

            // QR code that shows the original on MedCare
            if (script.verifyCode) {
                const link = `${window.location.origin}/verify/${script.verifyCode}`;
                drawQr(doc, link, 165, 245, 30);
                doc.setTextColor(0, 0, 0);
                doc.setFontSize(9);
                doc.setFont('helvetica', 'bold');
                doc.text('Check that this prescription is genuine', 15, 260);
                doc.setFont('helvetica', 'normal');
                doc.text('Scan the code, or open:', 15, 265);
                doc.setFontSize(8);
                doc.text(link, 15, 270);
            }

            // Footer
            doc.setFontSize(8);
            doc.setTextColor(150, 150, 150);
            doc.text('This is a digitally generated prescription.', 105, 285, { align: 'center' });

            doc.save(`Prescription_${script._id.substring(0, 8)}.pdf`);
            toast.success(t('Prescription downloaded!'));
        } catch (error) {
            console.error(error);
            toast.error(t('Failed to generate PDF'));
        }
    };

    const filteredPrescriptions = prescriptions.filter(script =>
        script.doctor?.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        script.medicines.some(m => m.name.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
                <p className="text-text-secondary animate-pulse">{t('Fetching your prescriptions...')}</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-3xl font-bold bg-gradient-to-r from-gray-900 via-primary to-primary-dark bg-clip-text text-transparent">
                        {t('My Prescriptions')}
                    </h2>
                    <p className="text-text-secondary mt-1">{t('View and download your digital medical prescriptions')}</p>
                </div>
                <div className="relative w-full md:max-w-xs mt-4 md:mt-0">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                    <input
                        type="text"
                        placeholder={t('Search by doctor or medicine...')}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="input-field pl-10"
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {filteredPrescriptions.length === 0 ? (
                    <div className="col-span-full glass-card p-16 flex flex-col items-center justify-center text-center space-y-4">
                        <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center">
                            <Pill size={40} className="text-slate-300" />
                        </div>
                        <div>
                            <h3 className="text-xl font-bold text-gray-900">{t('No prescriptions found')}</h3>
                            <p className="text-text-secondary">{t("You don't have any prescriptions matching your search.")}</p>
                        </div>
                    </div>
                ) : (
                    filteredPrescriptions.map((script) => {
                        const running = (script.schedule || []).filter((m) => m.times.length && m.until && m.until >= today());
                        // Last day within 3 days, or finished in the last 2 weeks
                        const ending = (script.schedule || []).filter((m) => m.until && m.until <= addDays(today(), 3) && m.until >= addDays(today(), -14));
                        return (
                            <div key={script._id} className="glass-card group hover:shadow-2xl hover:scale-[1.01] transition-all duration-300 overflow-hidden flex flex-col">
                                {/* Card Header */}
                                <div className="p-4 sm:p-6 border-b border-slate-50 bg-gradient-to-r from-white to-slate-50/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                                    <div className="flex gap-4">
                                        <div className="w-12 h-12 rounded-xl bg-primary-light flex items-center justify-center text-primary-dark shadow-sm">
                                            <User size={24} />
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-gray-900 text-lg group-hover:text-primary transition-colors">Dr. {script.doctor?.name}</h3>
                                            <div className="flex items-center gap-2 text-sm text-text-secondary">
                                                <Clipboard size={14} className="text-slate-400" />
                                                <span>{script.doctor?.specialization}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="text-left sm:text-right w-full sm:w-auto mt-2 sm:mt-0">
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-slate-100 rounded-full text-xs font-bold text-slate-500 shadow-sm">
                                            <Calendar size={12} className="text-primary" />
                                            {shortDate(script.date)}
                                        </span>
                                    </div>
                                </div>

                                {/* Card Content - Medicine List */}
                                <div className="p-6 flex-grow space-y-4 bg-white/40">
                                    <h4 className="text-xs font-bold tracking-wider text-slate-400 flex items-center gap-2">
                                        <Pill size={14} /> {t('Prescribed Medicines')}
                                    </h4>
                                    <div className="grid grid-cols-1 gap-3">
                                        {script.medicines.map((med, idx) => (
                                            <div key={idx} className="flex items-center gap-4 p-3 rounded-xl bg-white border border-slate-50 hover:border-primary/20 hover:shadow-sm transition-all group/med">
                                                <div className="w-8 h-8 rounded-full bg-primary-light/50 flex items-center justify-center text-primary group-hover/med:bg-primary group-hover/med:text-white transition-colors">
                                                    <small className="font-bold text-[10px]">{idx + 1}</small>
                                                </div>
                                                <div className="flex-grow">
                                                    <p className="font-bold text-gray-800 text-sm">{med.name}</p>
                                                    <div className="flex items-center gap-3 mt-1">
                                                        <span className="text-[11px] font-medium px-2 py-0.5 bg-blue-50 text-blue-600 rounded-full">{med.dosage}</span>
                                                        <div className="flex items-center gap-1 text-[11px] text-slate-500">
                                                            <Clock size={10} />
                                                            <span>{med.frequency}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <span className="text-[11px] font-bold text-slate-400">{med.duration}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    <button type="button" onClick={() => setExplained((open) => ({ ...open, [script._id]: !open[script._id] }))}
                                        aria-expanded={Boolean(explained[script._id])}
                                        className="btn-outline flex w-full items-center justify-center gap-2 !px-3 !py-2 text-sm">
                                        <Languages size={16} />
                                        {explained[script._id] ? t('Hide the explanation') : t('Explain in simple words')}
                                    </button>

                                    {explained[script._id] && (
                                        <div className="space-y-3 border border-slate-100 bg-white p-3" lang="en">
                                            <p className="text-xs font-bold text-slate-500">In simple words · आसान भाषा में</p>
                                            {script.medicines.map((med, idx) => {
                                                const say = explainMedicine(med);
                                                return (
                                                    <div key={idx} className={`space-y-1 border-l-4 pl-3 ${say.clear ? 'border-primary' : 'border-warning'}`}>
                                                        <p className="text-sm font-bold text-gray-900">{med.name}</p>
                                                        <p className="text-sm text-slate-700" lang="en">{say.en}</p>
                                                        <p className="text-sm text-slate-700" lang="hi">{say.hi}</p>
                                                    </div>
                                                );
                                            })}
                                            {canSpeak() && (
                                                <div className="flex flex-wrap gap-2">
                                                    {[['hi', 'सुनें (हिन्दी)', !hindiVoice], ['en', 'Listen (English)', false]].map(([lang, label, off]) => (
                                                        <button key={lang} type="button" disabled={off} onClick={() => listen(script, lang)}
                                                            aria-pressed={reading === `${script._id}:${lang}`}
                                                            className={`${reading === `${script._id}:${lang}` ? 'btn-primary' : 'btn-outline'} flex items-center gap-2 !px-3 !py-1.5 text-xs disabled:opacity-40`}>
                                                            {reading === `${script._id}:${lang}` ? <VolumeX size={14} /> : <Volume2 size={14} />} {label}
                                                        </button>
                                                    ))}
                                                    {!hindiVoice && <p className="slot-note" lang="en">This device has no Hindi voice. Install one in the phone's language settings, or listen in English. / इस फ़ोन में हिन्दी आवाज़ नहीं है।</p>}
                                                </div>
                                            )}
                                            <p className="slot-note" lang="en">
                                                This only explains what your doctor wrote. It does not give any diagnosis or advice. If anything is unclear, ask your doctor or pharmacist.
                                            </p>
                                            <p className="slot-note" lang="hi">
                                                यह सिर्फ़ वही समझाता है जो डॉक्टर ने लिखा है। इसमें कोई जाँच-नतीजा या सलाह नहीं है। कुछ भी साफ़ न हो तो अपने डॉक्टर या फ़ार्मासिस्ट से पूछें।
                                            </p>
                                        </div>
                                    )}

                                    {ending.length > 0 && (
                                        <div className="space-y-2 border border-amber-300 bg-amber-50 p-3">
                                            <p className="text-sm font-bold text-slate-800">{t('Medicine ending soon')}</p>
                                            {ending.map((m, idx) => (
                                                <p key={idx} className="text-sm text-slate-700">
                                                    {m.until >= today()
                                                        ? t('{name}: last day {date}', { name: m.name, date: shortDate(`${m.until}T00:00:00`) })
                                                        : t('{name}: finished on {date}', { name: m.name, date: shortDate(`${m.until}T00:00:00`) })}
                                                </p>
                                            ))}
                                            <button type="button" disabled={asking === script._id || asked[script._id]} onClick={() => askRefill(script)}
                                                className="btn-outline flex w-full items-center justify-center gap-2 !px-3 !py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60">
                                                <RefreshCw size={16} /> {asked[script._id] ? t('Refill requested') : t('Ask for a refill')}
                                            </button>
                                            <p className="slot-note">{t('This only tells your doctor. No medicine is sent.')}</p>
                                        </div>
                                    )}

                                    {script.notes && (
                                        <div className="relative mt-4 p-4 bg-warning/5 rounded-2xl border border-warning/10 overflow-hidden">
                                            <div className="absolute top-0 right-0 p-2 opacity-10">
                                                <FileText size={40} className="text-warning" />
                                            </div>
                                            <span className="block text-xs font-bold text-warning/80 mb-1">{t("Doctor's Note")}</span>
                                            <p className="text-sm text-gray-700 leading-relaxed italic">"{script.notes}"</p>
                                        </div>
                                    )}

                                    {script.followUpDate && (
                                        <p className="slot-note">{t('Follow-up visit: {date}', { date: shortDate(`${script.followUpDate}T00:00:00`) })}</p>
                                    )}

                                    {running.length > 0 && (
                                        <div className="space-y-2 border border-slate-100 bg-white p-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="text-xs font-bold text-slate-500">{t('Medicine reminders')}</span>
                                                <button type="button" onClick={() => setReminders(script, !script.reminders)} aria-pressed={Boolean(script.reminders)}
                                                    className="btn-outline flex items-center gap-2 !px-3 !py-1.5 text-xs">
                                                    {script.reminders ? <><BellOff size={14} /> {t('Turn off')}</> : <><Bell size={14} /> {t('Turn on')}</>}
                                                </button>
                                            </div>
                                            {script.reminders && running.map((m, idx) => (
                                                <p key={idx} className="flex flex-wrap justify-between gap-2 text-sm text-slate-700">
                                                    <span className="font-semibold">{m.name}</span>
                                                    <span>{m.times.map(clock).join(', ')} · {t('until {date}', { date: shortDate(`${m.until}T00:00:00`) })}</span>
                                                </p>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Card Actions */}
                                <div className="p-4 sm:p-6 pt-0 mt-auto">
                                    <button
                                        onClick={() => downloadPDF(script)}
                                        className="glass-button w-full flex items-center justify-center gap-2 group/btn"
                                    >
                                        <Download size={18} className="group-hover/btn:-translate-y-0.5 transition-transform" />
                                        <span>{t('Download Digital PDF')}</span>
                                    </button>
                                    <div className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-slate-400 font-medium">
                                        <CheckCircle2 size={12} className="text-success" />
                                        {t('Verified Digital Prescription')}
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};

export default MyPrescriptions;
