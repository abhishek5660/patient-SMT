import { lazyPage } from '../lazyPage';

export const doctorPages = {
    DoctorOverview: lazyPage(() => import('../components/doctor/DoctorOverview')),
    DoctorQueue: lazyPage(() => import('../components/doctor/DoctorQueue')),
    DoctorAppointments: lazyPage(() => import('../components/doctor/DoctorAppointments')),
    MyPatients: lazyPage(() => import('../components/doctor/MyPatients')),
    PrescriptionManagement: lazyPage(() => import('../components/doctor/PrescriptionManagement')),
    DoctorReports: lazyPage(() => import('../components/doctor/DoctorReports')),
    DoctorEarnings: lazyPage(() => import('../components/doctor/DoctorEarnings')),
    DoctorProfile: lazyPage(() => import('../components/doctor/DoctorProfile')),
};
