import { LayoutDashboard, Calendar, Users, FileText, Activity, DollarSign, User, Stethoscope, Ticket } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import PortalLayout from './PortalLayout';

const navItems = [
    { path: '/doctor-dashboard', label: 'Overview', short: 'Home', icon: LayoutDashboard, dock: true },
    { path: '/doctor-dashboard/queue', label: 'Token Queue', short: 'Queue', icon: Ticket, dock: true },
    { path: '/doctor-dashboard/appointments', label: 'Appointments', short: 'Visits', icon: Calendar, dock: true },
    { path: '/doctor-dashboard/patients', label: 'My Patients', short: 'Patients', icon: Users, dock: true },
    { path: '/doctor-dashboard/prescriptions', label: 'Prescriptions', icon: FileText },
    { path: '/doctor-dashboard/reports', label: 'Patient Reports', icon: Activity },
    { path: '/doctor-dashboard/earnings', label: 'Earnings', icon: DollarSign },
    { path: '/doctor-dashboard/profile', label: 'Profile Settings', icon: User },
];

const brand = { icon: Stethoscope, title: 'MedCare Dr.', subtitle: 'Physician Portal' };

const theme = {
    logo: 'bg-gradient-to-tr from-teal-600 to-blue-500 shadow-teal-500/20',
    title: 'from-slate-900 to-slate-900',
    subtitle: 'text-teal-500',
    bellActive: 'bg-teal-600 text-white border-teal-600',
    hoverText: 'hover:text-teal-600',
    groupHoverText: 'group-hover:text-teal-600',
    badge: 'text-teal-600 bg-teal-50',
    unread: 'bg-teal-50/50 border-teal-100 shadow-sm',
    dot: 'bg-teal-500',
    avatar: 'from-teal-100 to-blue-100 text-teal-600',
    role: 'text-teal-600',
    navActive: 'from-teal-600 to-blue-600 shadow-teal-500/30',
    status: 'from-teal-50 to-blue-50 border-teal-100/50',
    statusIcon: 'text-teal-600',
    statusTitle: 'text-teal-900',
    statusText: 'text-teal-700/80',
};

const DoctorLayout = ({ children }) => {
    const { user } = useAuth();
    const profile = {
        shortName: `Dr. ${user?.name?.split(' ')[0] || 'Doctor'}`,
        fullName: `Dr. ${user?.name || 'Guest User'}`,
        role: user?.specialization || 'Physician',
    };

    return (
        <PortalLayout navItems={navItems} brand={brand} theme={theme} profile={profile} profilePath="/doctor-dashboard/profile">
            {children}
        </PortalLayout>
    );
};

export default DoctorLayout;
