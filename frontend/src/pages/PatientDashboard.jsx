import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import PatientLayout from '../components/PatientLayout';
import { PageSkeleton } from '../components/ui/Loaders';
import { usePreloadPages } from '../lazyPage';
import { patientPages } from '../routes/patientPages';

const PatientDashboard = () => {
    usePreloadPages(patientPages);

    return (
        <PatientLayout>
            <Suspense fallback={<PageSkeleton />}>
                <Outlet />
            </Suspense>
        </PatientLayout>
    );
};

export default PatientDashboard;
