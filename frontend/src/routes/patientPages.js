import { lazyPage } from '../lazyPage';

export const patientPages = {
    DashboardOverview: lazyPage(() => import('../components/patient/DashboardOverview')),
    MyToken: lazyPage(() => import('../components/patient/MyToken')),
    MyAppointments: lazyPage(() => import('../components/patient/MyAppointments')),
    MyPrescriptions: lazyPage(() => import('../components/patient/MyPrescriptions')),
    MedicalReports: lazyPage(() => import('../components/patient/MedicalReports')),
    BillingPayments: lazyPage(() => import('../components/patient/BillingPayments')),
    ProfileSettings: lazyPage(() => import('../components/patient/ProfileSettings')),
    FamilyMembers: lazyPage(() => import('../components/patient/FamilyMembers')),
    BloodDonors: lazyPage(() => import('../components/patient/BloodDonors')),
    MyEmergencyCard: lazyPage(() => import('../components/patient/MyEmergencyCard')),
    MyVitals: lazyPage(() => import('../components/patient/MyVitals')),
};
