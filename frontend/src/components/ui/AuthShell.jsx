import { Activity, CalendarCheck, FileText, ShieldCheck } from 'lucide-react';
import { useT, LanguageSwitch } from '../../i18n/LanguageContext';

const highlights = [
    { icon: CalendarCheck, label: 'Book and manage appointments' },
    { icon: FileText, label: 'Prescriptions and reports in one place' },
    { icon: ShieldCheck, label: 'Dedicated patient, doctor and admin portals' },
];

const bars = [42, 64, 50, 78, 60, 90, 72, 100];

// Decorative split-screen frame shared by the sign-in and sign-up pages
const AuthShell = ({ children }) => {
    const { t } = useT();

    return (
        <div className="relative flex min-h-screen items-center justify-center overflow-clip p-4 sm:p-8">
            <div className="absolute right-4 top-4 z-20 sm:right-8 sm:top-6">
                <LanguageSwitch />
            </div>
            <div className="relative z-10 grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
                <aside className="relative hidden min-h-[600px] animate-slide-up flex-col justify-between overflow-hidden border-t-4 border-blue-500 bg-slate-900 p-10 text-white lg:flex">
                    <div className="relative flex items-center gap-3">
                        <div className="bg-blue-500 p-3 text-white">
                            <Activity size={24} />
                        </div>
                        <span className="text-xl font-bold">MedCare</span>
                    </div>

                    <div className="relative">
                        <h1 className="text-4xl font-extrabold leading-tight">{t('Healthcare that feels clear and effortless.')}</h1>
                        <ul className="stagger mt-8 space-y-3">
                            {highlights.map(({ icon: Icon, label }) => (
                                <li key={label} className="flex items-center gap-3 border-t border-white/20 px-1 py-3 transition-all duration-300 hover:translate-x-2 hover:border-blue-500">
                                    <Icon size={18} className="text-blue-400" />
                                    <span className="text-sm font-semibold">{t(label)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="relative" aria-hidden="true">
                        <svg viewBox="0 0 400 60" className="mb-4 h-14 w-full" fill="none">
                            <path
                                d="M0 32 H90 L104 14 L120 52 L136 6 L152 32 H240 L252 22 L264 40 L276 32 H400"
                                stroke="#F58F05" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                                pathLength="1" strokeDasharray="1" className="animate-draw"
                            />
                        </svg>
                        <div className="flex h-20 items-end gap-3">
                            {bars.map((height, i) => (
                                <div
                                    key={i}
                                    className="flex-1 origin-bottom animate-grow bg-blue-500 transition-colors hover:bg-white"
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
};

export default AuthShell;
