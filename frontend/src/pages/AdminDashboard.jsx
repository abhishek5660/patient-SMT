import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import AdminLayout from '../components/AdminLayout';
import { PageSkeleton } from '../components/ui/Loaders';
import { usePreloadPages } from '../lazyPage';
import { adminPages } from '../routes/adminPages';

const AdminDashboard = () => {
    usePreloadPages(adminPages);

    return (
        <AdminLayout>
            <Suspense fallback={<PageSkeleton />}>
                <Outlet />
            </Suspense>
        </AdminLayout>
    );
};

export default AdminDashboard;
