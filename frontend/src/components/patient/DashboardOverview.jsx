import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
    Calendar, FileText, Activity, AlertCircle, Clock,
    ChevronRight, ArrowUpRight, TrendingUp, TrendingDown,
    Heart, Droplets, Zap, User, ArrowRight, CheckCircle2
} from 'lucide-react';
import {
    AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
    Tooltip, ResponsiveContainer
} from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';
import API_BASE_URL from '../../config';
import AnimatedNumber from '../ui/AnimatedNumber';
import { ChartTooltip, verticalGradient } from '../ui/Charts';
import { CHART_COLORS, AXIS_TICK, GRID_STROKE, BAR_CURSOR, LINE_CURSOR } from '../ui/chartTheme';
import { auth } from '../../live';
import { useT } from '../../i18n/LanguageContext';
import { bpTone, sugarTone, formatDay, formatWhen } from '../ui/vitals';
import { ToneBadge } from './MyVitals';

const StatCard = ({ title, value, icon: Icon, color, subtext, delay, trend, onClick }) => (
    <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: delay / 4000 }}
        onClick={onClick}
        className="glass-card p-4 sm:p-6 relative overflow-hidden group hover:shadow-2xl hover:scale-[1.02] transition-all duration-300 cursor-pointer"
    >
        <div className={`absolute -right-4 -top-4 w-24 h-24 ${color} opacity-[0.05] rounded-full group-hover:scale-150 transition-transform duration-700`}></div>
        <div className="flex justify-between items-start relative z-10">
            <div>
                <p className="text-xs font-bold text-slate-400">{title}</p>
                <div className="flex items-baseline gap-2 mt-1">
                    <h3 className="text-3xl font-bold text-gray-900 tracking-tight"><AnimatedNumber value={value} /></h3>
                    {trend && (
                        <span className={`flex items-center text-[10px] font-bold ${trend > 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                            {trend > 0 ? <TrendingUp size={12} className="mr-0.5" /> : <TrendingDown size={12} className="mr-0.5" />}
                            {Math.abs(trend)}%
                        </span>
                    )}
                </div>
            </div>
            <div className={`w-12 h-12 rounded-xl ${color} bg-opacity-10 flex items-center justify-center ${color.replace('bg-', 'text-')} shadow-sm border border-white/20 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110`}>
                <Icon size={22} />
            </div>
        </div>
        {subtext && (
            <div className="mt-4 flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span className="flex items-center gap-1">
                    <div className={`w-1.5 h-1.5 rounded-full ${color}`}></div>
                    {subtext}
                </span>
                <ArrowUpRight size={14} className="opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all text-primary" />
            </div>
        )}
    </motion.div>
);

const HealthChart = ({ data, dataKey, color, title, icon: Icon, action }) => {
    const stroke = color.includes('blue') ? CHART_COLORS.iris : color.includes('emerald') ? CHART_COLORS.mint : CHART_COLORS.orchid;

    return (
    <div className="flex flex-col h-full">
        <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-2">
                <div className={`p-2 rounded-lg ${color} bg-opacity-10 ${color.replace('bg-', 'text-')}`}>
                    <Icon size={18} />
                </div>
                <h4 className="font-bold text-gray-800">{title}</h4>
            </div>
            {action}
        </div>
        <div className="flex-grow min-h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 10, right: 8, left: 8, bottom: 8 }}>
                    <defs>
                        {verticalGradient(`color-${dataKey}`, stroke, stroke, 0.38, 0)}
                    </defs>
                    <CartesianGrid strokeDasharray="4 6" vertical={false} stroke={GRID_STROKE} />
                    <XAxis dataKey="ts" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={formatDay} axisLine={false} tickLine={false} tick={AXIS_TICK} dy={10} minTickGap={28} padding={{ left: 12, right: 12 }} />
                    <Tooltip cursor={LINE_CURSOR} content={(p) => <ChartTooltip {...p} label={p.label ? formatWhen(p.label) : ''} />} />
                    <Area
                        type="monotone"
                        dataKey={dataKey}
                        name={title}
                        stroke={stroke}
                        strokeWidth={3.5}
                        fillOpacity={1}
                        fill={`url(#color-${dataKey})`}
                        dot={{ r: 4, fill: '#fff', stroke, strokeWidth: 2.5 }}
                        activeDot={{ r: 7, fill: stroke, stroke: '#fff', strokeWidth: 3 }}
                        animationDuration={1200}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    </div>
    );
};

const DashboardOverview = () => {
    const navigate = useNavigate();
    const { t } = useT();
    const [data, setData] = useState({
        appointments: [],
        prescriptions: [],
        reports: [],
        bills: []
    });
    const [loading, setLoading] = useState(true);
    // The patient's own readings of the last week; the page works without them
    const [vitals, setVitals] = useState(null);

    useEffect(() => {
        axios.get(`${API_BASE_URL}/api/vitals?days=7`, auth())
            .then(({ data: res }) => setVitals(res.data))
            .catch(() => setVitals({ readings: [], summary: null }));
    }, []);

    useEffect(() => {
        const fetchDashboardData = async () => {
            try {
                const token = localStorage.getItem('token');
                const config = { headers: { Authorization: `Bearer ${token}` } };

                const [apptRes, preRes, repRes, billRes] = await Promise.all([
                    axios.get(`${API_BASE_URL}/api/appointments`, config),
                    axios.get(`${API_BASE_URL}/api/prescriptions`, config),
                    axios.get(`${API_BASE_URL}/api/reports`, config),
                    axios.get(`${API_BASE_URL}/api/payments`, config)
                ]);

                setData({
                    appointments: apptRes.data.data || [],
                    prescriptions: preRes.data.data || [],
                    reports: repRes.data.data || [],
                    bills: billRes.data.data || []
                });
            } catch (error) {
                console.error("Error fetching dashboard data:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchDashboardData();
    }, []);

    const { appointments, prescriptions, reports, bills } = data;

    // Stats calculation
    // Open visits from today onwards, soonest first
    const startOfToday = new Date().setHours(0, 0, 0, 0);
    const upcoming = appointments
        .filter(a => ['pending', 'scheduled'].includes(a.status) && new Date(a.appointmentDate) >= startOfToday)
        .sort((a, b) => new Date(a.appointmentDate) - new Date(b.appointmentDate));
    const upcomingAppts = upcoming.length;
    const pendingBills = bills.filter(b => b.status === 'pending');
    const totalPending = pendingBills.reduce((sum, b) => sum + (b.totalAmount || b.amount || 0), 0);

    // Real readings, oldest first, for the charts
    const readings = (vitals?.readings || []).map((r) => ({ ...r, ts: new Date(r.takenAt).getTime() })).sort((a, b) => a.ts - b.ts);
    const heartRows = readings.filter((r) => r.heartRate !== null);
    const sugarBpRows = readings
        .filter((r) => r.glucose !== null || r.systolic !== null)
        .map((r) => ({ name: formatDay(r.takenAt), glucose: r.glucose, bp: r.systolic }));
    const latestBp = vitals?.summary?.bloodPressure?.latest;
    const latestSugar = vitals?.summary?.glucose?.latest;
    const addReading = (
        <button type="button" onClick={() => navigate('/patient-dashboard/vitals')} className="shrink-0 whitespace-nowrap text-xs font-bold text-primary underline">
            {t('Add a reading')}
        </button>
    );

    // Real events from the patient's own records, newest first (nothing is made up)
    const activityTimeline = [
        ...reports.map((r) => ({ type: 'report', title: `Report added: ${r.title || r.reportType || 'Medical report'}`, at: r.uploadedAt, icon: Activity, color: 'blue' })),
        ...prescriptions.map((p) => ({ type: 'prescription', title: `Prescription from Dr. ${p.doctor?.name || 'your doctor'}`, at: p.date || p.createdAt, icon: FileText, color: 'emerald' })),
        ...bills.filter((b) => b.status === 'completed').map((b) => ({ type: 'payment', title: `Payment of $${b.amount} received`, at: b.paidAt || b.createdAt, icon: CheckCircle2, color: 'emerald' })),
        ...appointments.filter((a) => a.status === 'completed').map((a) => ({ type: 'appointment', title: `Visit with Dr. ${a.doctor?.name || 'your doctor'} completed`, at: a.appointmentDate, icon: Calendar, color: 'purple' })),
    ]
        .filter((item) => item.at && !Number.isNaN(new Date(item.at).getTime()))
        .sort((a, b) => new Date(b.at) - new Date(a.at))
        .slice(0, 4);

    if (loading) return (
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
            <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
            <p className="text-slate-400 font-medium animate-pulse">Loading your health pulse...</p>
        </div>
    );

    return (
        <div className="space-y-6 sm:space-y-8 pb-8">
            {/* Elegant Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                >
                    <h1 className="text-3xl sm:text-4xl font-semibold bg-clip-text text-transparent bg-gradient-to-r from-slate-900 via-primary to-primary-dark tracking-tight">
                        Health Pulse
                    </h1>
                    <p className="text-sm sm:text-base text-slate-500 font-medium flex items-center gap-2 mt-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse flex-shrink-0"></span>
                        Live health dashboard • {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}
                    </p>
                </motion.div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
                    <button
                        onClick={() => navigate('/patient-dashboard/billing')}
                        className="btn-outline w-full sm:w-auto justify-center"
                    >
                        Medical Invoices
                    </button>
                    <button
                        onClick={() => navigate('/patient-dashboard/profile')}
                        className="glass-button w-full sm:w-auto justify-center"
                    >
                        Manage Profile
                    </button>
                </div>
            </div>

            {/* Smart Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                    title="Upcoming Appts"
                    value={upcomingAppts}
                    icon={Calendar}
                    color="bg-blue-500"
                    subtext={upcomingAppts > 0 ? "Next visit scheduled" : "No visits scheduled"}
                    delay={100}
                    onClick={() => navigate('/patient-dashboard/appointments')}
                />
                <StatCard
                    title="Prescriptions"
                    value={prescriptions.length}
                    icon={FileText}
                    color="bg-emerald-500"
                    subtext={`${prescriptions.length > 5 ? 'Active' : 'Recent'} dosages`}
                    delay={200}
                    onClick={() => navigate('/patient-dashboard/prescriptions')}
                />
                <StatCard
                    title="Med Reports"
                    value={reports.length}
                    icon={Zap}
                    color="bg-purple-500"
                    subtext="View latest results"
                    delay={300}
                    onClick={() => navigate('/patient-dashboard/reports')}
                />
                <StatCard
                    title="Due Balance"
                    value={`$${totalPending}`}
                    icon={AlertCircle}
                    color="bg-orange-500"
                    subtext={`${pendingBills.length} pending invoices`}
                    delay={400}
                    onClick={() => navigate('/patient-dashboard/billing')}
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-8">
                {/* Visual Vitals (Interactive Charts) */}
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.25, delay: 0.08 }}
                    className="glass-card p-4 sm:p-6 lg:p-8"
                >
                    <div className="flex flex-col md:flex-row gap-8">
                        <div className="flex-1">
                            {heartRows.length > 0 ? (
                                <HealthChart
                                    data={heartRows}
                                    dataKey="heartRate"
                                    color="bg-blue-500"
                                    title={t('Heart rate')}
                                    icon={Heart}
                                    action={addReading}
                                />
                            ) : (
                                <div className="flex flex-col h-full">
                                    <div className="flex items-center gap-2 mb-6">
                                        <div className="p-2 rounded-lg bg-blue-500 bg-opacity-10 text-blue-500"><Heart size={18} /></div>
                                        <h4 className="font-bold text-gray-800">{t('Heart rate')}</h4>
                                    </div>
                                    <div className="flex flex-grow min-h-[180px] flex-col items-center justify-center gap-3 border-2 border-dashed border-slate-300 p-4 text-center">
                                        <p className="text-sm font-semibold text-slate-500">{t('No readings this week yet. Add your heart rate, blood pressure or sugar to see your chart here.')}</p>
                                        <button type="button" onClick={() => navigate('/patient-dashboard/vitals')} className="btn-primary">{t('Add a reading')}</button>
                                    </div>
                                </div>
                            )}
                        </div>
                        <div className="w-px bg-slate-100 hidden md:block"></div>
                        <div className="w-full md:w-64 space-y-6">
                            <div onClick={() => navigate('/patient-dashboard/vitals')} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 group cursor-pointer hover:bg-white transition-all">
                                <div className="flex justify-between items-center mb-1">
                                    <span className="text-[10px] font-bold text-slate-400">{t('Latest blood sugar')}</span>
                                    {latestSugar && <ToneBadge tone={sugarTone(latestSugar.value, latestSugar.timing)} />}
                                </div>
                                <div className="flex items-baseline gap-1">
                                    <span className="text-2xl font-bold text-slate-800">{latestSugar ? latestSugar.value : '--'}</span>
                                    <span className="text-xs text-slate-400">mg/dL</span>
                                </div>
                            </div>
                            <div onClick={() => navigate('/patient-dashboard/vitals')} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 group cursor-pointer hover:bg-white transition-all">
                                <div className="flex justify-between items-center mb-1">
                                    <span className="text-[10px] font-bold text-slate-400">{t('Latest blood pressure')}</span>
                                    {latestBp && <ToneBadge tone={bpTone(latestBp.systolic, latestBp.diastolic)} />}
                                </div>
                                <div className="flex items-baseline gap-1">
                                    <span className="text-2xl font-bold text-slate-800">{latestBp ? `${latestBp.systolic}/${latestBp.diastolic}` : '--'}</span>
                                    <span className="text-xs text-slate-400">mmHg</span>
                                </div>
                            </div>
                            <button
                                onClick={() => navigate('/patient-dashboard/reports')}
                                className="w-full py-4 rounded-2xl border-2 border-dashed border-slate-200 text-slate-400 text-sm font-bold hover:border-primary/50 hover:text-primary transition-all flex items-center justify-center gap-2"
                            >
                                <Zap size={16} />
                                View All Reports
                            </button>
                        </div>
                    </div>
                </motion.div>

                {/* Weekly glucose and blood pressure */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: 0.12 }}
                    className="glass-card p-4 sm:p-6 lg:p-8"
                >
                    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <div className="p-2 rounded-lg bg-purple-50 text-purple-600">
                                <Droplets size={18} />
                            </div>
                            <h4 className="font-bold text-gray-800">{t('Blood sugar and upper blood pressure')}</h4>
                        </div>
                        <div className="flex gap-4 text-xs font-bold text-slate-500">
                            <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-purple-500" />{t('Blood sugar')}</span>
                            <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-teal-500" />{t('Upper BP')}</span>
                        </div>
                    </div>
                    {sugarBpRows.length === 0 ? (
                        <p className="flex h-40 items-center justify-center border-2 border-dashed border-slate-300 px-4 text-center text-sm font-semibold text-slate-500">{t('No readings this week yet.')}</p>
                    ) : (
                    <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={sugarBpRows} barGap={5} margin={{ top: 6, right: 6, left: -20, bottom: 0 }}>
                                <defs>
                                    {verticalGradient('vitalGlucose', CHART_COLORS.orchid, CHART_COLORS.iris, 1, 0.6)}
                                    {verticalGradient('vitalBp', CHART_COLORS.iris, CHART_COLORS.iris, 1, 0.7)}
                                </defs>
                                <CartesianGrid strokeDasharray="4 6" vertical={false} stroke={GRID_STROKE} />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={AXIS_TICK} />
                                <YAxis axisLine={false} tickLine={false} tick={AXIS_TICK} />
                                <Tooltip cursor={BAR_CURSOR} content={<ChartTooltip />} />
                                <Bar dataKey="glucose" name={t('Blood sugar')} fill="url(#vitalGlucose)" color={CHART_COLORS.orchid} radius={0} maxBarSize={18} />
                                <Bar dataKey="bp" name={t('Upper BP')} fill="url(#vitalBp)" color={CHART_COLORS.iris} radius={0} maxBarSize={18} animationBegin={150} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                    )}
                </motion.div>
                </div>

                {/* Right Column: Next Visit & Activity */}
                <div className="space-y-8 flex flex-col">
                    {/* Next Visit Card */}
                    <motion.div
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.25, delay: 0.12 }}
                        className="glass-card p-4 sm:p-6 bg-gradient-to-br from-primary-dark via-primary to-blue-600 border-none relative overflow-hidden group"
                    >
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-x-4 -translate-y-8 blur-3xl group-hover:scale-150 transition-transform duration-1000"></div>
                        <h2 className="text-white font-bold text-lg relative z-10 flex items-center gap-2">
                            <Clock size={20} className="text-white/60" />
                            Next Appointment
                        </h2>

                        {upcomingAppts > 0 ? (
                            <div className="mt-6 relative z-10">
                                {upcoming
                                    .slice(0, 1)
                                    .map(appt => (
                                        <div key={appt._id} className="space-y-4">
                                            <div className="flex gap-4 items-center">
                                                <div className="w-16 h-16 bg-white/20 backdrop-blur-md rounded-2xl flex flex-col items-center justify-center text-white ring-1 ring-white/30">
                                                    <span className="text-[10px] font-semibold opacity-60">
                                                        {new Date(appt.appointmentDate).toLocaleString('default', { month: 'short' })}
                                                    </span>
                                                    <span className="text-2xl font-semibold">
                                                        {new Date(appt.appointmentDate).getDate()}
                                                    </span>
                                                </div>
                                                <div className="text-white">
                                                    <p className="font-semibold text-xl leading-tight">Dr. {appt.doctor?.name}</p>
                                                    <p className="text-white/70 text-sm font-medium flex items-center gap-1 mt-1">
                                                        {appt.doctor?.specialization}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="pt-4 flex items-center justify-between border-t border-white/20">
                                                <div className="flex items-center gap-1.5 text-white/80 font-bold text-xs tracking-wide">
                                                    <Clock size={14} />
                                                    {new Date(appt.appointmentDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </div>
                                                <button
                                                    onClick={() => navigate('/patient-dashboard/appointments')}
                                                    className="p-2 bg-white/20 hover:bg-white/30 rounded-full text-white transition-colors"
                                                >
                                                    <ArrowRight size={18} />
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                }
                            </div>
                        ) : (
                            <div className="mt-8 text-white/80 space-y-4">
                                <p className="text-sm font-medium">No upcoming appointments found. Stay ahead of your health schedule!</p>
                                <button
                                    onClick={() => navigate('/patient-dashboard/appointments')}
                                    className="w-full py-3 bg-white text-primary font-semibold rounded-xl hover:scale-[1.02] transition-transform"
                                >
                                    Book Now
                                </button>
                            </div>
                        )}
                    </motion.div>

                    {/* Recent activity timeline */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: 0.16 }}
                        className="glass-card p-4 sm:p-6 flex-grow"
                    >
                        <h4 className="text-xs font-semibold text-slate-400 mb-6 flex items-center justify-between">
                            Recent Activity
                            <button
                                onClick={() => navigate('/patient-dashboard/reports')}
                                className="text-primary hover:text-primary-dark lowercase normal-case"
                            >
                                View All
                            </button>
                        </h4>
                        <div className="space-y-6">
                            {activityTimeline.length === 0 && (
                                <p className="text-sm font-medium text-slate-400">{t('Nothing yet. Reports, prescriptions, payments and visits will show here.')}</p>
                            )}
                            {activityTimeline.map((item, i) => (
                                <div
                                    key={i}
                                    onClick={() => navigate(`/patient-dashboard/${{ report: 'reports', payment: 'billing', prescription: 'prescriptions' }[item.type] || 'appointments'}`)}
                                    className="flex gap-4 group cursor-pointer"
                                >
                                    <div className={`relative z-10 w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center bg-${item.color}-50 text-${item.color}-600 border border-${item.color}-100 group-hover:bg-${item.color}-600 group-hover:text-white transition-all duration-300`}>
                                        <item.icon size={18} />
                                        {i !== activityTimeline.length - 1 && (
                                            <div className="absolute top-10 w-0.5 h-6 bg-slate-100"></div>
                                        )}
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-slate-800 group-hover:text-primary transition-colors">{item.title}</p>
                                        <p className="text-xs text-slate-400 font-medium">{formatWhen(item.at)}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </motion.div>
                </div>
            </div>
        </div>
    );
};

export default DashboardOverview;
