import { lazyPage } from '../lazyPage';

export const adminPages = {
    AdminOverview: lazyPage(() => import('../components/admin/AdminOverview')),
    ManageDoctors: lazyPage(() => import('../components/admin/ManageDoctors')),
    ManagePatients: lazyPage(() => import('../components/admin/ManagePatients')),
    AdminAppointments: lazyPage(() => import('../components/admin/AdminAppointments')),
    FinancialManagement: lazyPage(() => import('../components/admin/FinancialManagement')),
    AdminProfile: lazyPage(() => import('../components/admin/AdminProfile')),
};
