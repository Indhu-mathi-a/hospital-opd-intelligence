import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { HospitalAuthProvider } from './contexts/HospitalAuthContext';
import { AppShell } from './layouts/AppShell';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { DelayManagementPage } from './pages/DelayManagementPage';
import { DepartmentsPage } from './pages/DepartmentsPage';
import { DoctorQueuePage } from './pages/DoctorQueuePage';
import { DoctorsPage } from './pages/DoctorsPage';
import { HomePage } from './pages/HomePage';
import { LeaveManagementPage } from './pages/LeaveManagementPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ReceptionistDashboardPage } from './pages/ReceptionistDashboardPage';
import { ShiftManagementPage } from './pages/ShiftManagementPage';
import { StaffManagementPage } from './pages/StaffManagementPage';
import { StaffWorkspacePage } from './pages/StaffWorkspacePage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';

const routerBase = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';

export default function App() {
  return (
    <HospitalAuthProvider>
      <BrowserRouter basename={routerBase === '/' ? undefined : routerBase}>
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
      </BrowserRouter>
    </HospitalAuthProvider>
  );
}
