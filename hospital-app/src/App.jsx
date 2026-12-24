import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { LoadingSpinner } from './components/LoadingSpinner';
import { ProtectedRoute } from './components/ProtectedRoute';
import { HospitalAuthProvider } from './contexts/HospitalAuthContext';
import { AppShell } from './layouts/AppShell';
import { HomePage } from './pages/HomePage';

const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const DelayManagementPage = lazy(() =>
  import('./pages/DelayManagementPage').then((m) => ({ default: m.DelayManagementPage }))
);
const DepartmentsPage = lazy(() =>
  import('./pages/DepartmentsPage').then((m) => ({ default: m.DepartmentsPage }))
);
const DoctorQueuePage = lazy(() =>
  import('./pages/DoctorQueuePage').then((m) => ({ default: m.DoctorQueuePage }))
);
const DoctorsPage = lazy(() =>
  import('./pages/DoctorsPage').then((m) => ({ default: m.DoctorsPage }))
);
const LeaveManagementPage = lazy(() =>
  import('./pages/LeaveManagementPage').then((m) => ({ default: m.LeaveManagementPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const ReceptionistDashboardPage = lazy(() =>
  import('./pages/ReceptionistDashboardPage').then((m) => ({ default: m.ReceptionistDashboardPage }))
);
const ShiftManagementPage = lazy(() =>
  import('./pages/ShiftManagementPage').then((m) => ({ default: m.ShiftManagementPage }))
);
const StaffManagementPage = lazy(() =>
  import('./pages/StaffManagementPage').then((m) => ({ default: m.StaffManagementPage }))
);
const StaffWorkspacePage = lazy(() =>
  import('./pages/StaffWorkspacePage').then((m) => ({ default: m.StaffWorkspacePage }))
);
const UnauthorizedPage = lazy(() =>
  import('./pages/UnauthorizedPage').then((m) => ({ default: m.UnauthorizedPage }))
);

const routerBase = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';

export default function App() {
  return (
    <HospitalAuthProvider>
      <BrowserRouter basename={routerBase === '/' ? undefined : routerBase}>
        <Suspense fallback={<LoadingSpinner label="Loading page..." />}>
          <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route
              path="/workspace"
              element={
                <ProtectedRoute allowedRoles={['ADMIN', 'RECEPTIONIST', 'DOCTOR']}>
                  <StaffWorkspacePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/departments"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <DepartmentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/doctors"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <DoctorsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/staff"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <StaffManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/shifts"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <ShiftManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/leaves"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <LeaveManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reception/desk"
              element={
                <ProtectedRoute allowedRoles={['ADMIN', 'RECEPTIONIST']}>
                  <ReceptionistDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/doctor/queue"
              element={
                <ProtectedRoute allowedRoles={['ADMIN', 'DOCTOR']}>
                  <DoctorQueuePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/delays"
              element={
                <ProtectedRoute allowedRoles={['ADMIN', 'RECEPTIONIST', 'DOCTOR']}>
                  <DelayManagementPage />
                </ProtectedRoute>
              }
            />
            <Route path="/status" element={<HomePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
        </Suspense>
      </BrowserRouter>
    </HospitalAuthProvider>
  );
}
