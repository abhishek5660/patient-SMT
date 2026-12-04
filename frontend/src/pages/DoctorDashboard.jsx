import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import DoctorLayout from '../components/DoctorLayout';
import { PageSkeleton } from '../components/ui/Loaders';
import { usePreloadPages } from '../lazyPage';
import { doctorPages } from '../routes/doctorPages';

const DoctorDashboard = () => {
    usePreloadPages(doctorPages);

    return (
        <DoctorLayout>
            <Suspense fallback={<PageSkeleton />}>
                <Outlet />
            </Suspense>
        </DoctorLayout>
    );
};

export default DoctorDashboard;
