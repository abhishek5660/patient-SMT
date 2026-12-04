import { lazyPage } from '../lazyPage';

export const patientPages = {
    DashboardOverview: lazyPage(() => import('../components/patient/DashboardOverview')),
    MyAppointments: lazyPage(() => import('../components/patient/MyAppointments')),
    MyPrescriptions: lazyPage(() => import('../components/patient/MyPrescriptions')),
    MedicalReports: lazyPage(() => import('../components/patient/MedicalReports')),
    BillingPayments: lazyPage(() => import('../components/patient/BillingPayments')),
    ProfileSettings: lazyPage(() => import('../components/patient/ProfileSettings')),
};
