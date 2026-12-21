import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import ReceptionLayout from '../components/ReceptionLayout';
import { PageSkeleton } from '../components/ui/Loaders';

const ReceptionDashboard = () => (
    <ReceptionLayout>
        <Suspense fallback={<PageSkeleton />}>
            <Outlet />
        </Suspense>
    </ReceptionLayout>
);

export default ReceptionDashboard;
