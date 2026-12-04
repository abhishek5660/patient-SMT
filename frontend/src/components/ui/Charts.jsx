import { CHART_COLORS } from './chartTheme';

// Frosted tooltip shared by every chart
export const ChartTooltip = ({ active, payload, label, format = (v) => v }) => {
    if (!active || !payload?.length) return null;
    const rows = payload.filter((row) => row.type !== 'none');

    return (
        <div className="rounded-2xl border border-blue-100 bg-white/95 px-4 py-3 shadow-xl backdrop-blur">
            {label && <p className="mb-1.5 text-xs font-bold text-slate-400">{label}</p>}
            {rows.map((row) => (
                <p key={row.dataKey} className="flex items-center gap-2 text-sm font-bold text-slate-800">
                    <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: row.payload?.color || CHART_COLORS[row.dataKey] || row.stroke || row.color }}
                    />
                    <span className="font-semibold text-slate-500">{row.name}</span>
                    <span className="ml-auto pl-3">{format(row.value)}</span>
                </p>
            ))}
        </div>
    );
};

// Vertical gradient, referenced from a chart as fill="url(#id)"
export const verticalGradient = (id, from, to = from, fromOpacity = 1, toOpacity = 0.55) => (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={from} stopOpacity={fromOpacity} />
        <stop offset="100%" stopColor={to} stopOpacity={toOpacity} />
    </linearGradient>
);
