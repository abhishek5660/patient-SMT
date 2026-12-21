import { Link, useLocation } from 'react-router-dom';
import { Ticket, UserCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import SignOutButton from './ui/SignOutButton';

const NAV = [
    { path: '/receptionist-dashboard', label: 'Token Queue', icon: Ticket },
    { path: '/receptionist-dashboard/account', label: 'My Account', icon: UserCircle2 },
];

// The front-desk screen: a slim top bar and the queue. No medical or financial pages exist here.
const ReceptionLayout = ({ children }) => {
    const { user } = useAuth();
    const { pathname } = useLocation();

    return (
        <div className="min-h-screen font-sans">
            <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
                <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-8">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center bg-primary text-white"><Ticket size={20} /></div>
                        <div className="leading-tight">
                            <p className="text-lg font-bold text-slate-900">MedCare</p>
                            <p className="text-[10px] font-bold tracking-[0.2em] text-primary">FRONT DESK</p>
                        </div>
                    </div>

                    <nav className="flex items-center gap-1" aria-label="Front desk">
                        {NAV.map((item) => {
                            const active = pathname === item.path;
                            const Icon = item.icon;
                            return (
                                <Link key={item.path} to={item.path} className={`flex items-center gap-2 px-4 py-2 text-sm font-bold transition-colors ${active ? 'bg-primary text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'}`}>
                                    <Icon size={18} /> {item.label}
                                </Link>
                            );
                        })}
                    </nav>

                    <div className="flex items-center gap-3">
                        <div className="hidden text-right leading-tight sm:block">
                            <p className="text-sm font-bold text-slate-800">{user?.name}</p>
                            <p className="text-xs text-slate-500">{user?.email}</p>
                        </div>
                        <div className="w-32"><SignOutButton /></div>
                    </div>
                </div>
            </header>

            <main className="mx-auto w-full max-w-[1600px] px-4 py-6 lg:px-8">{children}</main>
        </div>
    );
};

export default ReceptionLayout;
