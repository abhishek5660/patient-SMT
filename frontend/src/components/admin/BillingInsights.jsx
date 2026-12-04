import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { ChartTooltip, verticalGradient } from '../ui/Charts';
import { CHART_COLORS, AXIS_TICK, GRID_STROKE, BAR_CURSOR } from '../ui/chartTheme';

const STATUS_COLORS = {
    paid: CHART_COLORS.mint,
    partial: CHART_COLORS.amber,
    pending: CHART_COLORS.coral,
    cancelled: '#8E95B8',
    refunded: CHART_COLORS.orchid,
};

const money = (v) => `$${v.toLocaleString()}`;

// Totals per calendar month, oldest first, limited to the latest six
const byMonth = (invoices) => {
    const months = new Map();
    [...invoices]
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
        .forEach((inv) => {
            const name = new Date(inv.createdAt).toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
            const month = months.get(name) || { name, billed: 0, collected: 0 };
            month.billed += inv.totalAmount || 0;
            month.collected += inv.paidAmount || 0;
            months.set(name, month);
        });
    return [...months.values()].slice(-6);
};

const byStatus = (invoices) => {
    const counts = {};
    invoices.forEach((inv) => {
        const status = inv.status || 'pending';
        counts[status] = (counts[status] || 0) + 1;
    });
    return Object.entries(counts).map(([status, value]) => ({
        name: status.charAt(0).toUpperCase() + status.slice(1),
        value,
        color: STATUS_COLORS[status] || CHART_COLORS.iris,
    }));
};

// Read-only charts drawn from the invoices already loaded on this page
const BillingInsights = ({ invoices }) => {
    const monthly = byMonth(invoices);
    const statuses = byStatus(invoices);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="glass-card p-6 lg:col-span-2">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="text-lg font-bold text-slate-800">Billed vs Collected</h3>
                        <p className="text-sm font-medium text-slate-500">By month of issue</p>
                    </div>
                    <div className="flex gap-4 text-xs font-bold text-slate-500">
                        <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-blue-500" />Billed</span>
                        <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-emerald-500" />Collected</span>
                    </div>
                </div>
                <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={monthly} barGap={6} margin={{ top: 6, right: 6, left: -4, bottom: 0 }}>
                            <defs>
                                {verticalGradient('billed', CHART_COLORS.iris, CHART_COLORS.orchid, 1, 0.7)}
                                {verticalGradient('collected', CHART_COLORS.mint, CHART_COLORS.lagoon, 1, 0.7)}
                            </defs>
                            <CartesianGrid strokeDasharray="4 6" vertical={false} stroke={GRID_STROKE} />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={AXIS_TICK} />
                            <YAxis axisLine={false} tickLine={false} tick={AXIS_TICK} tickFormatter={money} />
                            <Tooltip cursor={BAR_CURSOR} content={<ChartTooltip format={money} />} />
                            <Bar dataKey="billed" name="Billed" fill="url(#billed)" color={CHART_COLORS.iris} radius={[8, 8, 3, 3]} maxBarSize={30} />
                            <Bar dataKey="collected" name="Collected" fill="url(#collected)" color={CHART_COLORS.mint} radius={[8, 8, 3, 3]} maxBarSize={30} animationBegin={150} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            <div className="glass-card flex flex-col p-6">
                <h3 className="text-lg font-bold text-slate-800">Invoice Status</h3>
                <div className="relative h-48">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie data={statuses} dataKey="value" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={4} cornerRadius={8} stroke="none">
                                {statuses.map((s) => <Cell key={s.name} fill={s.color} />)}
                            </Pie>
                            <Tooltip content={<ChartTooltip />} />
                        </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-3xl font-extrabold text-slate-800">{invoices.length}</span>
                        <span className="text-xs font-bold text-slate-400">Invoices</span>
                    </div>
                </div>
                <div className="mt-auto space-y-2">
                    {statuses.map((s) => (
                        <div key={s.name} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-all duration-300 hover:translate-x-1 hover:bg-slate-50">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                            <span className="text-slate-600">{s.name}</span>
                            <span className="ml-auto text-slate-900">{s.value}</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default BillingInsights;
