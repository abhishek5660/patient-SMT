import { useState, useEffect, useCallback } from 'react';
import Portal from '../ui/Portal';
import axios from 'axios';
import { toast } from 'react-toastify';
import API_BASE_URL from '../../config';
import {
    Calendar, Clock, User, Search,
    Plus, X, AlertCircle,
    CalendarDays, Stethoscope, MessageSquare
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { useLive } from '../../live';
import { useT, uiLocale } from '../../i18n/LanguageContext';
import VoiceInput from '../ui/VoiceInput';
import { joinText } from '../ui/voice';
import { clock } from '../../i18n/format';
import JoinVideo from '../ui/JoinVideo';
import Modal from '../ui/Modal';
import { Stars, StarInput } from '../ui/Stars';
import { TokenTicket, tokenLabel } from '../ui/queue';
import DatePicker from 'react-datepicker';
import "react-datepicker/dist/react-datepicker.css";
import { motion, AnimatePresence } from 'framer-motion';

const EMPTY_SLOTS = { loading: false, slots: [], closed: false, onLeave: false, weekdays: [], minutes: null, failed: false };

const MyAppointments = () => {
    const { t } = useT();
    const [appointments, setAppointments] = useState([]);
    const [doctors, setDoctors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [filter, setFilter] = useState('all');

    // Form State
    const [selectedDoctor, setSelectedDoctor] = useState('');
    const [appointmentDate, setAppointmentDate] = useState(new Date());
    const [reason, setReason] = useState('');
    const [editMode, setEditMode] = useState(false);
    const [editId, setEditId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [ticket, setTicket] = useState(null);

    // Time slots for the chosen doctor and day
    const [slotInfo, setSlotInfo] = useState(EMPTY_SLOTS);
    const [slot, setSlot] = useState('');
    const [keepSlot, setKeepSlot] = useState('');
    const day = format(appointmentDate, 'yyyy-MM-dd');

    const [mode, setMode] = useState('in_person');
    // Ratings already given, by appointment, and the one being written
    const [ratings, setRatings] = useState({});
    const [rating, setRating] = useState(null);

    const fetchRatings = () => axios.get(`${API_BASE_URL}/api/reviews/mine`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
        .then(({ data }) => setRatings(Object.fromEntries(data.data.map((r) => [r.appointment, r]))))
        .catch(() => {});
    useEffect(() => { fetchRatings(); }, []);

    const saveRating = async (event) => {
        event.preventDefault();
        if (!rating.stars) return toast.error(t('Choose 1 to 5 stars'));
        try {
            const config = { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } };
            await axios.post(`${API_BASE_URL}/api/reviews`, { appointmentId: rating.id, rating: rating.stars, comment: rating.comment }, config);
            toast.success(t('Thank you for your feedback!'));
            setRating(null);
            fetchRatings();
        } catch (error) {
            toast.error(error.response?.data?.message || t('Operation failed'));
        }
    };

    const fetchData = async () => {
        try {
            const token = localStorage.getItem('token');
            const config = { headers: { Authorization: `Bearer ${token}` } };

            const [apptRes, docRes] = await Promise.all([
                axios.get(`${API_BASE_URL}/api/appointments`, config),
                axios.get(`${API_BASE_URL}/api/users/doctors`, config)
            ]);

            setAppointments(apptRes.data.data);
            setDoctors(docRes.data.data);
        } catch (error) {
            console.error(error);
            toast.error(t("Failed to fetch data"));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);
    useLive('queue', fetchData);

    const loadSlots = useCallback(async () => {
        if (!showModal || !selectedDoctor) {
            setSlotInfo(EMPTY_SLOTS);
            return;
        }
        setSlotInfo({ ...EMPTY_SLOTS, loading: true });
        try {
            const config = { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } };
            const own = editMode && editId ? `&excludeId=${editId}` : '';
            const { data } = await axios.get(`${API_BASE_URL}/api/appointments/slots?doctorId=${selectedDoctor}&date=${day}${own}`, config);
            setSlotInfo({ loading: false, slots: data.data.slots, closed: data.data.closed, onLeave: Boolean(data.data.onLeave), weekdays: data.data.weekdays, minutes: data.data.slotMinutes, failed: false });
            // Rescheduling starts on the current time when it is still a slot
            setSlot((chosen) => (data.data.slots.some((s) => s.startsAt === chosen && s.available) ? chosen
                : data.data.slots.some((s) => s.startsAt === keepSlot && s.available) ? keepSlot : ''));
        } catch (error) {
            setSlotInfo({ ...EMPTY_SLOTS, failed: true });
            setSlot('');
        }
    }, [showModal, selectedDoctor, day, editMode, editId, keepSlot]);

    useEffect(() => {
        loadSlots();
    }, [loadSlots]);

    const closeModal = () => {
        setShowModal(false);
        setEditMode(false);
        setEditId(null);
        setSlot('');
        setKeepSlot('');
    };

    const handleBookAppointment = async (e) => {
        e.preventDefault();
        if (saving) return;
        if (!slot) return toast.error(t('Choose a time slot'));
        setSaving(true);
        try {
            const token = localStorage.getItem('token');
            const config = { headers: { Authorization: `Bearer ${token}` } };

            if (editMode) {
                await axios.put(`${API_BASE_URL}/api/appointments/${editId}`, {
                    appointmentDate: slot,
                    reason
                }, config);
                toast.success(t("Appointment Rescheduled Successfully!"));
            } else {
                const res = await axios.post(`${API_BASE_URL}/api/appointments`, {
                    doctorId: selectedDoctor,
                    appointmentDate: slot,
                    reason,
                    mode
                }, config);
                toast.success(t("Appointment Booked Successfully!"));
                setTicket(res.data.ticket || null);
            }

            closeModal();
            fetchData();
            setSelectedDoctor('');
            setReason('');
        } catch (error) {
            toast.error(error.response?.data?.message || t("Operation failed"));
            // Someone may have just taken the slot: show what is free now
            if (error.response?.status === 409) {
                setSlot('');
                loadSlots();
            }
        } finally {
            setSaving(false);
        }
    };

    const handleOpenReschedule = (appt) => {
        setEditMode(true);
        setEditId(appt._id);
        setSelectedDoctor(appt.doctor?._id);
        setAppointmentDate(new Date(appt.appointmentDate));
        setKeepSlot(new Date(appt.appointmentDate).toISOString());
        setSlot('');
        setReason(appt.reason || '');
        setShowModal(true);
    };

    const handleCancel = async (id) => {
        if (!window.confirm(t("Are you sure you want to cancel?"))) return;
        try {
            const token = localStorage.getItem('token');
            const config = { headers: { Authorization: `Bearer ${token}` } };
            await axios.put(`${API_BASE_URL}/api/appointments/${id}`, { status: 'cancelled' }, config);
            toast.info(t("Appointment Cancelled"));
            fetchData();
        } catch (error) {
            toast.error(t("Failed to cancel"));
        }
    };

    const filteredAppointments = appointments.filter(appt => {
        if (filter === 'upcoming') return new Date(appt.appointmentDate) > new Date() && appt.status !== 'cancelled';
        if (filter === 'past') return new Date(appt.appointmentDate) <= new Date() || appt.status === 'cancelled';
        return true;
    });

    const getStatusStyle = (status) => {
        switch (status) {
            case 'approved': return 'bg-emerald-100 text-emerald-700 shadow-[0_0_15px_-3px_rgba(16,185,129,0.3)]';
            case 'cancelled': return 'bg-rose-100 text-rose-700';
            case 'no-show': return 'bg-rose-100 text-rose-700';
            case 'completed': return 'bg-blue-100 text-blue-700';
            default: return 'bg-amber-100 text-amber-700';
        }
    };

    const openBooking = () => {
        setEditMode(false);
        setEditId(null);
        setSelectedDoctor('');
        setReason('');
        setSlot('');
        setKeepSlot('');
        setMode('in_person');
        setAppointmentDate(new Date());
        setShowModal(true);
    };

    if (loading) return (
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
            <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
            <p className="text-slate-400 font-medium animate-pulse">{t('Synchronizing your schedule...')}</p>
        </div>
    );

    const open = slotInfo.slots.filter((s) => s.available);
    const doctorName = doctors.find((d) => d._id === selectedDoctor)?.name;

    return (
        <div className="space-y-8 pb-10">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                >
                    <h1 className="text-4xl font-semibold bg-clip-text text-transparent bg-gradient-to-r from-slate-900 to-slate-600 tracking-tight">
                        {t('My Appointments')}
                    </h1>
                    <p className="text-slate-500 font-medium mt-1">{t('Manage and schedule your clinical visits.')}</p>
                </motion.div>

                <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={openBooking}
                    className="glass-button flex items-center justify-center gap-2 group"
                >
                    <Plus size={20} className="group-hover:rotate-90 transition-transform duration-300" />
                    {t('Book New Visit')}
                </motion.button>
            </div>

            {/* Premium Filter Tabs */}
            <div className="flex items-center gap-3 overflow-x-auto pb-4 scrollbar-hide">
                {['all', 'upcoming', 'past'].map(f => (
                    <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`px-6 py-2.5 rounded-2xl text-sm font-black transition-all duration-300 capitalize whitespace-nowrap
                        ${filter === f
                                ? 'bg-primary text-white shadow-lg shadow-primary/30'
                                : 'bg-white/50 text-slate-500 border border-slate-200 hover:bg-white hover:border-primary/30'}`}
                    >
                        {t(f)}
                    </button>
                ))}
            </div>

            {/* Appointments Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
                <AnimatePresence mode="popLayout">
                    {filteredAppointments.length === 0 ? (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="col-span-full flex flex-col items-center justify-center py-20 glass-card border-dashed"
                        >
                            <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-4 border border-slate-100">
                                <CalendarDays size={40} className="text-slate-300" />
                            </div>
                            <h3 className="text-xl font-bold text-slate-800">{t('No appointments found')}</h3>
                            <p className="text-slate-400 mt-1">{t('Your health journey starts here.')}</p>
                            <button onClick={openBooking} className="mt-6 text-primary font-bold hover:underline">{t('Schedule your first visit')}</button>
                        </motion.div>
                    ) : (
                        filteredAppointments.map((appt, index) => (
                            <motion.div
                                layout
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.25, delay: Math.min(index, 5) * 0.03 }}
                                key={appt._id}
                                className="glass-card p-6 group hover:shadow-2xl transition-all duration-500 hover:-translate-y-1"
                            >
                                <div className="flex justify-between items-start mb-6">
                                    <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary/10 to-blue-100 flex items-center justify-center text-primary border border-primary/20 group-hover:scale-110 transition-transform">
                                            <User size={24} />
                                        </div>
                                        <div>
                                            <h3 className="font-semibold text-slate-900 group-hover:text-primary transition-colors">Dr. {appt.doctor?.name}</h3>
                                            <p className="text-xs text-primary font-bold tracking-wider">{appt.doctor?.specialization}</p>
                                        </div>
                                    </div>
                                    <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${getStatusStyle(appt.status)}`}>
                                        {t(appt.status)}
                                    </span>
                                </div>

                                <div className="space-y-4 mb-8">
                                    <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100 group-hover:bg-white transition-colors">
                                        <div className="w-10 h-10 rounded-xl bg-white border border-slate-100 shadow-sm flex flex-col items-center justify-center text-primary leading-none">
                                            <span className="text-[10px] font-semibold mb-0.5 opacity-60">
                                                {new Date(appt.appointmentDate).toLocaleString(uiLocale() || 'default', { month: 'short' })}
                                            </span>
                                            <span className="text-lg font-semibold">{new Date(appt.appointmentDate).getDate()}</span>
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold text-slate-800">
                                                {new Date(appt.appointmentDate).toLocaleDateString(uiLocale(), { weekday: 'long' })}
                                            </p>
                                            <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                                                <Clock size={12} />
                                                {new Date(appt.appointmentDate).toLocaleTimeString(uiLocale() || [], { hour: '2-digit', minute: '2-digit' })}
                                            </p>
                                        </div>
                                    </div>

                                    {appt.token?.number && (
                                        <Link to="/patient-dashboard/token" className="flex items-center justify-between border border-slate-200 px-4 py-2.5 transition-colors hover:border-blue-500">
                                            <span className="text-xs font-bold text-slate-500">{t('Token number')}</span>
                                            <span className="text-2xl font-semibold tabular-nums text-slate-900">{tokenLabel(appt.token.number)}</span>
                                        </Link>
                                    )}

                                    {appt.reason && (
                                        <div className="flex gap-3 text-sm text-slate-600 px-1">
                                            <MessageSquare size={16} className="text-slate-300 mt-1 flex-shrink-0" />
                                            <p className="leading-relaxed font-medium line-clamp-2 italic">"{appt.reason}"</p>
                                        </div>
                                    )}
                                </div>

                                {appt.mode === 'video' && !['cancelled', 'completed', 'no-show'].includes(appt.status) && (
                                    <JoinVideo appointmentId={appt._id} className="btn-primary mb-3 w-full" />
                                )}
                                {appt.status === 'completed' && (
                                    <button type="button"
                                        onClick={() => setRating({ id: appt._id, doctor: appt.doctor?.name, stars: ratings[appt._id]?.rating || 0, comment: ratings[appt._id]?.comment || '' })}
                                        className="btn-outline mb-3 flex w-full items-center justify-center gap-2">
                                        {ratings[appt._id] ? <><Stars value={ratings[appt._id].rating} /> {t('Change rating')}</> : t('Rate this visit')}
                                    </button>
                                )}

                                <div className="flex gap-3">
                                    {!['cancelled', 'completed', 'no-show'].includes(appt.status) ? (
                                        <>
                                            <button
                                                onClick={() => handleCancel(appt._id)}
                                                className="flex-1 py-3 rounded-xl border border-rose-100 text-rose-500 text-sm font-semibold hover:bg-rose-50 transition-colors"
                                            >
                                                {t('Cancel')}
                                            </button>
                                            <button
                                                onClick={() => handleOpenReschedule(appt)}
                                                className="flex-1 py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-shadow"
                                            >
                                                {t('Reschedule')}
                                            </button>
                                        </>
                                    ) : (
                                        <button className="w-full py-3 rounded-xl bg-slate-50 text-slate-300 text-sm font-semibold cursor-not-allowed">
                                            {appt.status === 'completed' ? t('Visit Completed') : appt.status === 'no-show' ? t('Marked Absent') : t('Appointment Cancelled')}
                                        </button>
                                    )}
                                </div>
                            </motion.div>
                        ))
                    )}
                </AnimatePresence>
            </div>

            <Modal isOpen={Boolean(ticket)} onClose={() => setTicket(null)} title={t('Appointment confirmed')} subtitle={t('We will notify you about 15 minutes before your turn.')} width="max-w-md">
                {ticket && (
                    <div className="space-y-4">
                        <TokenTicket {...ticket} />
                        <div className="flex gap-3">
                            <button type="button" onClick={() => setTicket(null)} className="btn-outline flex-1">{t('Done')}</button>
                            <Link to="/patient-dashboard/token" className="btn-primary flex-1 text-center">{t('View live status')}</Link>
                        </div>
                    </div>
                )}
            </Modal>

            <Modal isOpen={Boolean(rating)} onClose={() => setRating(null)} title={t('Rate this visit')} subtitle={rating ? `Dr. ${rating.doctor}` : ''} width="max-w-md">
                {rating && (
                    <form onSubmit={saveRating} className="space-y-4">
                        <StarInput value={rating.stars} onChange={(stars) => setRating({ ...rating, stars })} label={t('Rate this visit')} />
                        <textarea
                            value={rating.comment}
                            onChange={(e) => setRating({ ...rating, comment: e.target.value })}
                            maxLength={500}
                            className="input-field h-28 w-full resize-none"
                            placeholder={t('Tell the doctor how it went (optional)')}
                        />
                        <p className="text-xs font-medium text-slate-500">{t('Your stars count in the public average. Your words are shown only to the doctor, without your name.')}</p>
                        <button type="submit" className="btn-primary w-full">{t('Send rating')}</button>
                    </form>
                )}
            </Modal>

            {/* Booking Modal Upgrade */}
            <Portal><AnimatePresence>
                {showModal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-slate-900/60 z-50 flex items-end justify-center sm:items-center sm:p-4 backdrop-blur-md"
                    >
                        <motion.div
                            initial={{ scale: 0.96, y: 48 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.96, y: 48 }}
                            className="bg-white rounded-[32px] w-full max-w-xl shadow-2xl relative overflow-hidden overflow-y-auto max-h-[94dvh] border-t-4 border-blue-500 sm:border-t-0"
                        >
                            <div className="absolute top-0 right-0 p-12 bg-primary/5 rounded-bl-full pointer-events-none"></div>

                            <div className="p-6 sm:p-8 border-b border-slate-100 flex justify-between items-center bg-white relative">
                                <div>
                                    <h3 className="text-2xl font-semibold text-slate-900">{editMode ? t('Reschedule Visit') : t('Book Appointment')}</h3>
                                    <p className="text-sm text-slate-500 font-medium">
                                        {editMode ? t('Update your clinical schedule') : t('Choose your specialist and preferred time')}
                                    </p>
                                </div>
                                <motion.button
                                    whileHover={{ rotate: 90 }}
                                    onClick={closeModal}
                                    aria-label={t('Close')}
                                    className="p-2 bg-slate-100 text-slate-500 rounded-full hover:bg-slate-200 transition-colors"
                                >
                                    <X size={20} />
                                </motion.button>
                            </div>

                            <form onSubmit={handleBookAppointment} className="p-4 sm:p-8 space-y-6">
                                <div className="space-y-2">
                                    <label className="text-xs font-semibold text-slate-400 flex items-center gap-2">
                                        <Stethoscope size={14} className="text-primary" />
                                        {editMode ? t('Assigned Specialist') : t('Select Specialist')}
                                    </label>
                                    <div className="relative group">
                                        <select
                                            disabled={editMode}
                                            value={selectedDoctor}
                                            onChange={(e) => { setSelectedDoctor(e.target.value); setSlot(''); }}
                                            className="w-full p-4 rounded-2xl bg-slate-50 border border-slate-100 focus:bg-white focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-slate-800 appearance-none disabled:opacity-50 disabled:cursor-not-allowed"
                                            required
                                        >
                                            <option value="">{t('Choose a specialist...')}</option>
                                            {doctors.map(doc => (
                                                <option key={doc._id} value={doc._id}>Dr. {doc.name} • {doc.specialization || t('General Practice')}</option>
                                            ))}
                                        </select>
                                        {!editMode && (
                                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 border-l border-slate-200 pl-3">
                                                <Search size={18} />
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {!editMode && (
                                    <fieldset className="space-y-2">
                                        <legend className="mb-2 text-xs font-semibold text-slate-400">{t('Type of visit')}</legend>
                                        <div className="grid grid-cols-2 gap-2">
                                            {[['in_person', 'Clinic visit'], ['video', 'Video call']].map(([value, text]) => (
                                                <label key={value} className="alert-choice">
                                                    <input type="radio" name="visit-mode" checked={mode === value} onChange={() => setMode(value)} />
                                                    <span>{t(text)}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </fieldset>
                                )}

                                <div className="space-y-2">
                                    <label className="text-xs font-semibold text-slate-400 flex items-center gap-2">
                                        <Calendar size={14} className="text-primary" />
                                        {t('Preferred Date')}
                                    </label>
                                    <DatePicker
                                        selected={appointmentDate}
                                        onChange={(date) => { setAppointmentDate(date); setSlot(''); }}
                                        dateFormat="MMMM d, yyyy"
                                        className="w-full p-4 rounded-2xl bg-slate-50 border border-slate-100 focus:bg-white focus:border-primary outline-none transition-all font-bold text-slate-800"
                                        minDate={new Date()}
                                    />
                                </div>

                                <div className="space-y-3">
                                    <label className="text-xs font-semibold text-slate-400 flex flex-wrap items-center gap-x-2">
                                        <Clock size={14} className="text-primary" />
                                        {t('Available time slots')}
                                        {slotInfo.minutes ? <span className="font-medium opacity-70">· {t('{n} min per visit', { n: slotInfo.minutes })}</span> : null}
                                    </label>

                                    {!selectedDoctor && <p className="slot-note">{t('Choose a specialist to see their free times.')}</p>}
                                    {selectedDoctor && slotInfo.loading && <p className="slot-note animate-pulse">{t('Checking free times...')}</p>}
                                    {selectedDoctor && slotInfo.failed && <p className="slot-note text-red-600">{t('Could not load the time slots. Please try again.')}</p>}
                                    {selectedDoctor && !slotInfo.loading && !slotInfo.failed && slotInfo.onLeave && (
                                        <p className="slot-note">{t('Dr. {name} is on leave on this day. Please choose another date.', { name: doctorName || '' })}</p>
                                    )}
                                    {selectedDoctor && !slotInfo.loading && !slotInfo.failed && slotInfo.closed && !slotInfo.onLeave && (
                                        <p className="slot-note">
                                            {t('Dr. {name} does not see patients on this day.', { name: doctorName || '' })}{' '}
                                            {slotInfo.weekdays.length > 0 && t('Available on: {days}', { days: slotInfo.weekdays.map((d) => t(d)).join(', ') })}
                                        </p>
                                    )}
                                    {selectedDoctor && !slotInfo.loading && !slotInfo.failed && !slotInfo.closed && open.length === 0 && (
                                        <p className="slot-note">{t('No free slots left on this day. Please choose another date.')}</p>
                                    )}
                                    {slotInfo.slots.length > 0 && !slotInfo.loading && (
                                        <div className="slot-grid" role="radiogroup" aria-label={t('Available time slots')}>
                                            {slotInfo.slots.map((s) => (
                                                <button
                                                    key={s.startsAt}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={slot === s.startsAt}
                                                    disabled={!s.available}
                                                    onClick={() => setSlot(s.startsAt)}
                                                    className="slot-btn"
                                                >
                                                    {clock(s.time)}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-semibold text-slate-400 flex items-center gap-2">
                                        <AlertCircle size={14} className="text-primary" />
                                        {t('Reason for Visit')}
                                    </label>
                                    <textarea
                                        value={reason}
                                        onChange={(e) => setReason(e.target.value)}
                                        className="w-full p-4 rounded-2xl bg-slate-50 border border-slate-100 focus:bg-white focus:border-primary outline-none transition-all h-24 resize-none font-bold text-slate-800 placeholder:text-slate-300"
                                        placeholder={t('Briefly describe your symptoms or concern...')}
                                        required
                                    />
                                    <VoiceInput onText={(spoken) => setReason((current) => joinText(current, spoken))} />
                                </div>

                                <div className="pt-4 flex flex-col sm:flex-row gap-3 sm:gap-4">
                                    <button
                                        type="button"
                                        onClick={closeModal}
                                        className="flex-1 py-4 text-slate-400 font-semibold hover:text-slate-600 transition-colors"
                                    >
                                        {t('Cancel')}
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={saving || !slot}
                                        className="disabled:opacity-60 flex-[2] py-4 bg-primary text-white rounded-[20px] font-semibold shadow-xl shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
                                    >
                                        {saving ? t('Please wait...') : editMode ? t('Update Schedule') : t('Confirm Booking')}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence></Portal>
        </div>
    );
};

export default MyAppointments;
