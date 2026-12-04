import { Activity, CalendarCheck, FileText, ShieldCheck } from 'lucide-react';

const highlights = [
    { icon: CalendarCheck, label: 'Book and manage appointments' },
    { icon: FileText, label: 'Prescriptions and reports in one place' },
    { icon: ShieldCheck, label: 'Dedicated patient, doctor and admin portals' },
];

const bars = [42, 64, 50, 78, 60, 90, 72, 100];

// Decorative split-screen frame shared by the sign-in and sign-up pages
const AuthShell = ({ children }) => (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4 sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 h-[28rem] w-[28rem] animate-drift rounded-full bg-[radial-gradient(closest-side,rgba(111,93,242,0.28),transparent)]" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 h-[30rem] w-[30rem] animate-drift rounded-full bg-[radial-gradient(closest-side,rgba(14,167,166,0.26),transparent)]" />

        <div className="relative z-10 grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
            <aside className="relative hidden min-h-[600px] animate-slide-up flex-col justify-between overflow-hidden rounded-[2rem] bg-brand p-10 text-white shadow-2xl lg:flex">
                <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full border-[40px] border-white/10" />
                <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-white/10" />

                <div className="relative flex items-center gap-3">
                    <div className="rounded-2xl bg-white/20 p-3 ring-1 ring-white/30">
                        <Activity size={24} />
                    </div>
                    <span className="text-xl font-bold">MedCare</span>
                </div>

                <div className="relative">
                    <h1 className="text-4xl font-extrabold leading-tight">Healthcare that feels clear and effortless.</h1>
                    <ul className="stagger mt-8 space-y-3">
                        {highlights.map(({ icon: Icon, label }) => (
                            <li key={label} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/20 transition-all duration-300 hover:translate-x-2 hover:bg-white/20">
                                <Icon size={18} />
                                <span className="text-sm font-semibold">{label}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="relative" aria-hidden="true">
                    <svg viewBox="0 0 400 60" className="mb-4 h-14 w-full" fill="none">
                        <path
                            d="M0 32 H90 L104 14 L120 52 L136 6 L152 32 H240 L252 22 L264 40 L276 32 H400"
                            stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                            pathLength="1" strokeDasharray="1" className="animate-draw"
                        />
                    </svg>
                    <div className="flex h-20 items-end gap-3">
                        {bars.map((height, i) => (
                            <div
                                key={i}
                                className="flex-1 origin-bottom animate-grow rounded-t-lg bg-gradient-to-t from-white/20 to-white/70 transition-colors hover:to-white"
                                style={{ height: `${height}%`, animationDelay: `${i * 70}ms` }}
                            />
                        ))}
                    </div>
                </div>
            </aside>

            <div className="flex justify-center">{children}</div>
        </div>
    </div>
);

export default AuthShell;
