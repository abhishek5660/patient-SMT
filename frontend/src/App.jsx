import { Suspense, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './i18n/LanguageContext';
import Login from './pages/Login';
import Register from './pages/Register';
import { lazyPage } from './lazyPage';
import { SplashLoader } from './components/ui/Loaders';
import CustomCursor from './components/ui/CustomCursor';
import IntroSplash from './components/ui/IntroSplash';
import { shouldShowIntro } from './components/ui/introState';
import RequireRole from './components/ui/RequireRole';
import ErrorBoundary from './components/ui/ErrorBoundary';
import { patientPages } from './routes/patientPages';
import { doctorPages } from './routes/doctorPages';
import { adminPages } from './routes/adminPages';

// Screens are downloaded on demand, which keeps the first load small
const PatientDashboard = lazyPage(() => import('./pages/PatientDashboard'));
const DoctorDashboard = lazyPage(() => import('./pages/DoctorDashboard'));
const AdminDashboard = lazyPage(() => import('./pages/AdminDashboard'));
const ReceptionDashboard = lazyPage(() => import('./pages/ReceptionDashboard'));
const ReceptionAccount = lazyPage(() => import('./components/reception/ReceptionAccount'));
const ForgotPassword = lazyPage(() => import('./pages/ForgotPassword'));
const ResetPassword = lazyPage(() => import('./pages/ResetPassword'));
const AcceptInvite = lazyPage(() => import('./pages/AcceptInvite'));
const PublicDoctors = lazyPage(() => import('./pages/PublicDoctors'));
const HealthCamps = lazyPage(() => import('./pages/HealthCamps'));
const EmergencyView = lazyPage(() => import('./pages/EmergencyView'));
const VerifyPrescription = lazyPage(() => import('./pages/VerifyPrescription'));
const Display = lazyPage(() => import('./pages/Display'));
const ClinicMap = lazyPage(() => import('./pages/ClinicMap'));
const NotFound = lazyPage(() => import('./pages/NotFound'));

const {
    DashboardOverview,
    MyToken,
    MyAppointments,
    MyPrescriptions,
    MedicalReports,
    BillingPayments,
    ProfileSettings,
    BloodDonors,
    FamilyMembers,
    MyEmergencyCard,
    MyVitals,
} = patientPages;

const {
    DoctorOverview,
    DoctorQueue,
    DoctorAppointments,
    MyPatients,
    PrescriptionManagement,
    DoctorReports,
    DoctorEarnings,
    DoctorProfile,
} = doctorPages;

const {
    AdminOverview,
    ManageDoctors,
    ManagePatients,
    AdminAppointments,
    TokenManagement,
    FinancialManagement,
    AdminProfile,
    HealthPosts,
    ClinicLocation,
    ManageReception,
} = adminPages;

// One crashed screen should not blank the whole app; going to another page clears it
const Guarded = ({ children }) => {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
};

function App() {
  const [intro, setIntro] = useState(shouldShowIntro);
  return (
    <Router>
      {intro && <IntroSplash onDone={() => setIntro(false)} />}
      <AuthProvider>
        <LanguageProvider>
        <Guarded>
        <Suspense fallback={<SplashLoader />}>
          <Routes>
            <Route path="/" element={<Navigate to="/login" />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/doctors" element={<PublicDoctors />} />
            <Route path="/health" element={<HealthCamps />} />
            <Route path="/emergency/:code" element={<EmergencyView />} />
            <Route path="/verify/:code" element={<VerifyPrescription />} />
            <Route path="/display" element={<Display />} />
            <Route path="/map" element={<ClinicMap />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password/:token" element={<ResetPassword />} />
            <Route path="/accept-invite/:token" element={<AcceptInvite />} />

            {/* Patient Routes */}
            <Route path="/patient-dashboard" element={<RequireRole role="patient"><PatientDashboard /></RequireRole>}>
              <Route index element={<DashboardOverview />} />
              <Route path="token" element={<MyToken />} />
              <Route path="appointments" element={<MyAppointments />} />
              <Route path="prescriptions" element={<MyPrescriptions />} />
              <Route path="reports" element={<MedicalReports />} />
              <Route path="billing" element={<BillingPayments />} />
              <Route path="profile" element={<ProfileSettings />} />
              <Route path="donors" element={<BloodDonors />} />
              <Route path="family" element={<FamilyMembers />} />
              <Route path="emergency" element={<MyEmergencyCard />} />
              <Route path="vitals" element={<MyVitals />} />
              <Route path="health" element={<HealthCamps embedded />} />
              <Route path="map" element={<ClinicMap embedded />} />
            </Route>

            {/* Doctor Routes */}
            <Route path="/doctor-dashboard" element={<RequireRole role="doctor"><DoctorDashboard /></RequireRole>}>
              <Route index element={<DoctorOverview />} />
              <Route path="queue" element={<DoctorQueue />} />
              <Route path="appointments" element={<DoctorAppointments />} />
              <Route path="patients" element={<MyPatients />} />
              <Route path="prescriptions" element={<PrescriptionManagement />} />
              <Route path="reports" element={<DoctorReports />} />
              <Route path="earnings" element={<DoctorEarnings />} />
              <Route path="profile" element={<DoctorProfile />} />
            </Route>

            {/* Admin Routes */}
            <Route path="/admin-dashboard" element={<RequireRole role="admin"><AdminDashboard /></RequireRole>}>
              <Route index element={<AdminOverview />} />
              <Route path="doctors" element={<ManageDoctors />} />
              <Route path="patients" element={<ManagePatients />} />
              <Route path="appointments" element={<AdminAppointments />} />
              <Route path="queue" element={<TokenManagement />} />
              <Route path="financials" element={<FinancialManagement />} />
              <Route path="settings" element={<AdminProfile />} />
              <Route path="health" element={<HealthPosts />} />
              <Route path="clinic" element={<ClinicLocation />} />
              <Route path="reception" element={<ManageReception />} />
            </Route>

            {/* Front desk: the token queue and walk-ins only */}
            <Route path="/receptionist-dashboard" element={<RequireRole role="receptionist"><ReceptionDashboard /></RequireRole>}>
              <Route index element={<TokenManagement />} />
              <Route path="account" element={<ReceptionAccount />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        </Guarded>
        <ToastContainer />
        <CustomCursor />
        </LanguageProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
