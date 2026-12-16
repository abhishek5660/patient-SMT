// Pieces shared by the token screens of all three dashboards
import { useT, uiLocale } from '../../i18n/LanguageContext';

export const tokenLabel = (number) => (number === null || number === undefined ? '—' : String(number).padStart(3, '0'));

const STATUS = {
    confirmed: ['Appointment Confirmed', 'badge-primary'],
    waiting: ['Waiting', 'badge-neutral'],
    approaching: ['Your Turn Approaching', 'badge-warning'],
    your_turn: ['Your Turn', 'badge-success'],
    in_progress: ['Consultation In Progress', 'badge-success'],
    called: ['Called', 'badge-warning'],
    serving: ['In Consultation', 'badge-primary'],
    completed: ['Completed', 'badge-success'],
    cancelled: ['Cancelled', 'badge-error'],
    no_show: ['No-Show', 'badge-error'],
};

export const statusText = (status) => STATUS[status]?.[0] || status;

export const StatusPill = ({ status }) => {
    const { t } = useT();
    return <span className={`badge whitespace-nowrap ${STATUS[status]?.[1] || 'badge-neutral'}`}>{t(statusText(status))}</span>;
};

export const visitTime = (value) => new Date(value).toLocaleTimeString(uiLocale() || [], { hour: '2-digit', minute: '2-digit' });

export const visitDate = (value) => new Date(value).toLocaleDateString(uiLocale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

// `t` is optional: screens that are not translated just get English
export const waitText = (minutes, t = (text, vars) => text.replace(/\{(\w+)\}/g, (_, key) => vars[key])) => {
    if (minutes === null || minutes === undefined) return '—';
    if (minutes < 1) return t('Soon');
    if (minutes < 60) return t('~{n} min', { n: minutes });
    return t('~{h} h {m} min', { h: Math.floor(minutes / 60), m: minutes % 60 });
};

export const LiveDot = () => {
    const { t } = useT();
    return (
        <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-500">
            <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
            {t('Live')}
        </span>
    );
};

export const StatTile = ({ label, value, hint, accent = false }) => (
    <div className="glass-card p-5">
        <p className="text-xs font-bold tracking-wider text-slate-500">{label}</p>
        <p className={`mt-2 text-3xl font-semibold tracking-tight tabular-nums ${accent ? 'text-blue-600' : 'text-slate-800'}`}>{value}</p>
        {hint && <p className="mt-1 truncate text-xs font-medium text-slate-400">{hint}</p>}
    </div>
);

export const QueueMessage = ({ title, text, onRetry }) => {
    const { t } = useT();
    return (
        <div className="glass-card flex flex-col items-center justify-center gap-2 border-dashed px-6 py-16 text-center">
            <h3 className="text-lg font-semibold text-slate-800">{title}</h3>
            {text && <p className="max-w-md text-sm text-slate-500">{text}</p>}
            {onRetry && <button type="button" onClick={onRetry} className="btn-outline mt-3">{t('Try again')}</button>}
        </div>
    );
};

// The slip a patient gets right after booking
export const TokenTicket = ({ token, appointmentDate, doctorName }) => {
    const { t } = useT();
    return (
        <div className="border-2 border-dashed border-slate-200">
            <div className="bg-slate-900 px-6 py-6 text-center text-white">
                <p className="text-xs font-bold tracking-[0.3em] opacity-70">{t('YOUR TOKEN')}</p>
                <p className="mt-1 text-7xl font-semibold tabular-nums text-blue-500">{tokenLabel(token)}</p>
            </div>
            <dl className="grid grid-cols-2 gap-4 p-5 text-sm">
                <div className="col-span-2">
                    <dt className="text-xs font-bold text-slate-400">{t('Doctor')}</dt>
                    <dd className="font-semibold text-slate-800">Dr. {doctorName}</dd>
                </div>
                <div>
                    <dt className="text-xs font-bold text-slate-400">{t('Date')}</dt>
                    <dd className="font-semibold text-slate-800">{visitDate(appointmentDate)}</dd>
                </div>
                <div>
                    <dt className="text-xs font-bold text-slate-400">{t('Time')}</dt>
                    <dd className="font-semibold text-slate-800">{visitTime(appointmentDate)}</dd>
                </div>
            </dl>
        </div>
    );
};
