import { CHART_COLORS } from './chartTheme';

// Tooltip shared by every chart
export const ChartTooltip = ({ active, payload, label, format = (v) => v }) => {
    if (!active || !payload?.length) return null;
    const rows = payload.filter((row) => row.type !== 'none');

    return (
        <div className="border border-slate-900 bg-white px-4 py-3">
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

// Flat fill (the theme has no gradients), referenced from a chart as fill="url(#id)"
export const verticalGradient = (id, from, _to, fromOpacity = 1) => (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={from} stopOpacity={fromOpacity} />
        <stop offset="100%" stopColor={from} stopOpacity={fromOpacity} />
    </linearGradient>
);
