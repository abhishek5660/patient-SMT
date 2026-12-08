import { Link } from 'react-router-dom';
import { Ticket } from 'lucide-react';
import { useQueueData } from '../../live';
import { LiveDot } from '../ui/queue';

// Today's token queue at a glance, on the admin overview
const TodayQueueCard = () => {
    const { data } = useQueueData('/api/queue/admin');
    if (!data) return null;
    const figures = [
        ['Today', data.stats.total],
        ['Waiting', data.stats.waiting],
        ['In consultation', data.stats.inProgress],
        ['Completed', data.stats.completed],
        ['No-show', data.stats.noShow],
    ];

    return (
        <section className="glass-card flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3 lg:w-56">
                <div className="flex h-12 w-12 items-center justify-center bg-slate-900 text-blue-500"><Ticket size={22} /></div>
                <div>
                    <h2 className="text-lg font-semibold text-slate-800">Token queue</h2>
                    <LiveDot />
                </div>
            </div>
            <dl className="grid flex-1 grid-cols-3 gap-3 sm:grid-cols-5">
                {figures.map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-xs font-bold text-slate-500">{label}</dt>
                        <dd className="text-2xl font-semibold tabular-nums text-slate-800">{value}</dd>
                    </div>
                ))}
            </dl>
            <Link to="/admin-dashboard/queue" className="btn-primary text-center">Manage queue</Link>
        </section>
    );
};

export default TodayQueueCard;
