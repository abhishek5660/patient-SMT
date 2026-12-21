import { Activity, LayoutDashboard, Calendar, FileText, FileBarChart, CreditCard, User, Ticket, Droplet, Siren, HeartPulse, Users, MapPin } from 'lucide-react';
import MemberBar, { useMember } from './patient/MemberBar';
import InstallApp from './ui/InstallApp';
import { useAuth } from '../context/AuthContext';
import PortalLayout from './PortalLayout';

const navItems = [
    { path: '/patient-dashboard', label: 'Overview', short: 'Home', icon: LayoutDashboard, dock: true },
    { path: '/patient-dashboard/token', label: 'My Token', short: 'Token', icon: Ticket, dock: true },
    { path: '/patient-dashboard/appointments', label: 'Appointments', short: 'Visits', icon: Calendar, dock: true },
    { path: '/patient-dashboard/prescriptions', label: 'Prescriptions', icon: FileText },
    { path: '/patient-dashboard/reports', label: 'Reports', icon: FileBarChart },
    { path: '/patient-dashboard/vitals', label: 'Health Readings', icon: Activity },
    { path: '/patient-dashboard/billing', label: 'Billing', icon: CreditCard, dock: true },
    { path: '/patient-dashboard/family', label: 'Family Members', icon: Users },
    { path: '/patient-dashboard/donors', label: 'Blood Donors', icon: Droplet },
    { path: '/patient-dashboard/emergency', label: 'Emergency Card', icon: Siren },
    { path: '/patient-dashboard/health', label: 'Health Camps', icon: HeartPulse },
    { path: '/patient-dashboard/map', label: 'Map', icon: MapPin },
    { path: '/patient-dashboard/profile', label: 'Profile Settings', icon: User },
];

const brand = { icon: LayoutDashboard, title: 'MedCare', subtitle: 'Patient Portal' };

const theme = {
    logo: 'bg-gradient-to-tr from-blue-600 via-purple-500 to-teal-500 shadow-blue-500/30',
    title: 'from-slate-900 to-slate-900',
    subtitle: 'text-blue-500',
    bellActive: 'bg-blue-600 text-white border-blue-600',
    hoverText: 'hover:text-blue-600',
    groupHoverText: 'group-hover:text-blue-600',
    badge: 'text-blue-600 bg-blue-50',
    unread: 'bg-blue-50/50 border-blue-100 shadow-sm',
    dot: 'bg-blue-500',
    avatar: 'from-blue-100 to-teal-100 text-blue-600',
    role: 'text-blue-600',
    navActive: 'from-blue-600 via-purple-500 to-blue-600 shadow-blue-500/30',
    status: 'from-blue-50 to-teal-50 border-blue-100/50',
    statusIcon: 'text-blue-600',
    statusTitle: 'text-blue-900',
    statusText: 'text-blue-700/80',
};

const PatientLayout = ({ children }) => {
    const { user } = useAuth();
    const member = useMember();
    const profile = {
        shortName: user?.name?.split(' ')[0] || 'User',
        fullName: user?.name || 'Guest User',
        role: 'Patient',
    };

    return (
        <PortalLayout navItems={navItems} brand={brand} theme={theme} profile={profile} profilePath="/patient-dashboard/profile">
            <InstallApp />
            <MemberBar />
            {/* Switching person reloads the page's records */}
            <div key={member?.id || 'self'}>{children}</div>
        </PortalLayout>
    );
};

export default PatientLayout;
