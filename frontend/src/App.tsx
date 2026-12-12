import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PatientDashboard } from './pages/patient/PatientDashboard';
import { PatientPolicies } from './pages/patient/PatientPolicies';
import { PatientSubmitClaim } from './pages/patient/PatientSubmitClaim';
import { PatientClaims } from './pages/patient/PatientClaims';
import { PatientProfile } from './pages/patient/PatientProfile';
import { HospitalDashboard } from './pages/hospital/HospitalDashboard';
import { HospitalPatients } from './pages/hospital/HospitalPatients';
import { HospitalSubmitClaim } from './pages/hospital/HospitalSubmitClaim';
import { HospitalClaims } from './pages/hospital/HospitalClaims';
import { ReviewerDashboard } from './pages/reviewer/ReviewerDashboard';
import { ReviewerQueue } from './pages/reviewer/ReviewerQueue';
import { ReviewerClaimWorkspace } from './pages/reviewer/ReviewerClaimWorkspace';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminClaims } from './pages/admin/AdminClaims';
import { AdminUsers } from './pages/admin/AdminUsers';
import { AdminPolicies } from './pages/admin/AdminPolicies';
import { AdminAuditLogs } from './pages/admin/AdminAuditLogs';
import { AdminSettings } from './pages/admin/AdminSettings';
import { UserRole } from './types';

const ProtectedRoute: React.FC<{ role?: UserRole; children: React.ReactElement }> = ({ role, children }) => {
  const { user, token, hasRole, defaultHomeRoute } = useAuth();
  if (!token || !user) return <Navigate to="/login" replace />;
  if (role && !hasRole(role)) return <Navigate to={defaultHomeRoute()} replace />;
  return children;
};

const RootRedirect: React.FC = () => {
  const { user, token, defaultHomeRoute } = useAuth();
  if (!token || !user) return <Navigate to="/login" replace />;
  return <Navigate to={defaultHomeRoute()} replace />;
};

export const AppRoutes: React.FC = () => (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/" element={<RootRedirect />} />

    <Route
      element={
        <ProtectedRoute>
          <AppShell />
        </ProtectedRoute>
      }
    >
      {/* Patient Portal */}
      <Route path="/patient/dashboard" element={<ProtectedRoute role="ROLE_PATIENT"><PatientDashboard /></ProtectedRoute>} />
      <Route path="/patient/policies" element={<ProtectedRoute role="ROLE_PATIENT"><PatientPolicies /></ProtectedRoute>} />
      <Route path="/patient/submit-claim" element={<ProtectedRoute role="ROLE_PATIENT"><PatientSubmitClaim /></ProtectedRoute>} />
      <Route path="/patient/claims" element={<ProtectedRoute role="ROLE_PATIENT"><PatientClaims /></ProtectedRoute>} />
      <Route path="/patient/profile" element={<ProtectedRoute role="ROLE_PATIENT"><PatientProfile /></ProtectedRoute>} />
      <Route path="/patient/notifications" element={<ProtectedRoute role="ROLE_PATIENT"><NotificationsPage /></ProtectedRoute>} />

      {/* Hospital Portal */}
      <Route path="/hospital/dashboard" element={<ProtectedRoute role="ROLE_HOSPITAL"><HospitalDashboard /></ProtectedRoute>} />
      <Route path="/hospital/patients" element={<ProtectedRoute role="ROLE_HOSPITAL"><HospitalPatients /></ProtectedRoute>} />
      <Route path="/hospital/submit-claim" element={<ProtectedRoute role="ROLE_HOSPITAL"><HospitalSubmitClaim /></ProtectedRoute>} />
      <Route path="/hospital/claims" element={<ProtectedRoute role="ROLE_HOSPITAL"><HospitalClaims /></ProtectedRoute>} />
      <Route path="/hospital/notifications" element={<ProtectedRoute role="ROLE_HOSPITAL"><NotificationsPage /></ProtectedRoute>} />

      {/* Insurance Reviewer Portal */}
      <Route path="/reviewer/dashboard" element={<ProtectedRoute role="ROLE_REVIEWER"><ReviewerDashboard /></ProtectedRoute>} />
      <Route path="/reviewer/queue" element={<ProtectedRoute role="ROLE_REVIEWER"><ReviewerQueue /></ProtectedRoute>} />
      <Route path="/reviewer/claims/:id" element={<ProtectedRoute role="ROLE_REVIEWER"><ReviewerClaimWorkspace /></ProtectedRoute>} />
      <Route path="/reviewer/notifications" element={<ProtectedRoute role="ROLE_REVIEWER"><NotificationsPage /></ProtectedRoute>} />

      {/* Admin Portal */}
      <Route path="/admin/dashboard" element={<ProtectedRoute role="ROLE_ADMIN"><AdminDashboard /></ProtectedRoute>} />
      <Route path="/admin/claims" element={<ProtectedRoute role="ROLE_ADMIN"><AdminClaims /></ProtectedRoute>} />
      <Route path="/admin/users" element={<ProtectedRoute role="ROLE_ADMIN"><AdminUsers /></ProtectedRoute>} />
      <Route path="/admin/policies" element={<ProtectedRoute role="ROLE_ADMIN"><AdminPolicies /></ProtectedRoute>} />
      <Route path="/admin/audit-logs" element={<ProtectedRoute role="ROLE_ADMIN"><AdminAuditLogs /></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute role="ROLE_ADMIN"><AdminSettings /></ProtectedRoute>} />
    </Route>

    <Route path="*" element={<RootRedirect />} />
  </Routes>
);

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
