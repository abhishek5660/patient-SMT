import { lazyPage } from '../lazyPage';

export const adminPages = {
    AdminOverview: lazyPage(() => import('../components/admin/AdminOverview')),
    ManageDoctors: lazyPage(() => import('../components/admin/ManageDoctors')),
    ManagePatients: lazyPage(() => import('../components/admin/ManagePatients')),
    TokenManagement: lazyPage(() => import('../components/admin/TokenManagement')),
    AdminAppointments: lazyPage(() => import('../components/admin/AdminAppointments')),
    FinancialManagement: lazyPage(() => import('../components/admin/FinancialManagement')),
    AdminProfile: lazyPage(() => import('../components/admin/AdminProfile')),
    HealthPosts: lazyPage(() => import('../components/admin/HealthPosts')),
    ClinicLocation: lazyPage(() => import('../components/admin/ClinicLocation')),
    ManageReception: lazyPage(() => import('../components/admin/ManageReception')),
};
