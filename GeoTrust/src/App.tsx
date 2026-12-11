import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/layout/Layout';
import { LoadingSpinner } from './components/common/LoadingSpinner';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { GeoTrustChatbot } from './components/ai/GeoTrustChatbot';

const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const PropertiesPage = lazy(() =>
  import('./pages/PropertiesPage').then((m) => ({ default: m.PropertiesPage }))
);
const AddPropertyPage = lazy(() =>
  import('./pages/AddPropertyPage').then((m) => ({ default: m.AddPropertyPage }))
);
const ApplicationsPage = lazy(() =>
  import('./pages/ApplicationsPage').then((m) => ({
    default: m.ApplicationsPage,
  }))
);
const TrackApplicationPage = lazy(() =>
  import('./pages/TrackApplicationPage').then((m) => ({
    default: m.TrackApplicationPage,
  }))
);
const OfficerDashboardPage = lazy(() =>
  import('./pages/OfficerDashboardPage').then((m) => ({
    default: m.OfficerDashboardPage,
  }))
);
const ReviewApplicationPage = lazy(() =>
  import('./pages/ReviewApplicationPage').then((m) => ({
    default: m.ReviewApplicationPage,
  }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  }))
);
const AdminUsersPage = lazy(() =>
  import('./pages/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage }))
);
const RoadCorridorPage = lazy(() =>
  import('./pages/RoadCorridorPage').then((m) => ({
    default: m.RoadCorridorPage,
  }))
);
const AcquisitionPage = lazy(() =>
  import('./pages/AcquisitionPage').then((m) => ({
    default: m.AcquisitionPage,
  }))
);
const BuildingPermissionsPage = lazy(() =>
  import('./pages/BuildingPermissionsPage').then((m) => ({
    default: m.BuildingPermissionsPage,
  }))
);
const PublicPortalPage = lazy(() =>
  import('./pages/PublicPortalPage').then((m) => ({
    default: m.PublicPortalPage,
  }))
);
const LedgerExplorerPage = lazy(() =>
  import('./pages/LedgerExplorerPage').then((m) => ({
    default: m.LedgerExplorerPage,
  }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);

function getHomePathForRole(role?: string): string {
  if (role === 'ADMIN') return '/admin';
  if (role === 'VERIFICATION_OFFICER') return '/officer';
  return '/dashboard';
}

// Route guard for authenticated users with strict role-based isolation
const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  roles?: string[];
}> = ({ children, roles }) => {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) return <LoadingSpinner message="Checking authentication..." />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (roles && user && !roles.includes(user.role)) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Layout>
              <ErrorBoundary>
                <Suspense fallback={<LoadingSpinner message="Loading workspace..." />}>
                  <Routes>
                  {/* Public */}
                  <Route path="/" element={<HomePage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />

                  {/* Citizen Workspace Routes (Strictly USER only — Admin/Officer auto-redirected) */}
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedRoute roles={['USER']}>
                        <DashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/properties"
                    element={
                      <ProtectedRoute roles={['USER']}>
                        <PropertiesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/properties/add"
                    element={
                      <ProtectedRoute roles={['USER']}>
                        <AddPropertyPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/properties/new"
                    element={
                      <ProtectedRoute roles={['USER']}>
                        <AddPropertyPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/applications"
                    element={
                      <ProtectedRoute roles={['USER']}>
                        <ApplicationsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/applications/:id/track"
                    element={
                      <ProtectedRoute>
                        <TrackApplicationPage />
                      </ProtectedRoute>
                    }
                  />

                  {/* Officer Portal */}
                  <Route
                    path="/officer"
                    element={
                      <ProtectedRoute roles={['VERIFICATION_OFFICER', 'ADMIN']}>
                        <OfficerDashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/officer/dashboard"
                    element={<Navigate to="/officer" replace />}
                  />
                  <Route
                    path="/officer/applications/:id/review"
                    element={
                      <ProtectedRoute roles={['VERIFICATION_OFFICER', 'ADMIN']}>
                        <ReviewApplicationPage />
                      </ProtectedRoute>
                    }
                  />

                  {/* Shared Governance & Identity Portals */}
                  <Route
                    path="/roads"
                    element={
                      <ProtectedRoute roles={['USER', 'VERIFICATION_OFFICER', 'ADMIN']}>
                        <RoadCorridorPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/acquisitions"
                    element={
                      <ProtectedRoute roles={['USER', 'VERIFICATION_OFFICER', 'ADMIN']}>
                        <AcquisitionPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/building-permissions"
                    element={
                      <ProtectedRoute roles={['USER', 'VERIFICATION_OFFICER', 'ADMIN']}>
                        <BuildingPermissionsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/verify-land"
                    element={
                      <ProtectedRoute roles={['ADMIN']}>
                        <PublicPortalPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/ledger"
                    element={
                      <ProtectedRoute roles={['VERIFICATION_OFFICER', 'ADMIN']}>
                        <LedgerExplorerPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute>
                        <ProfilePage />
                      </ProtectedRoute>
                    }
                  />

                  {/* Admin Portal */}
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute roles={['ADMIN']}>
                        <AdminDashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/dashboard"
                    element={<Navigate to="/admin" replace />}
                  />
                  <Route
                    path="/admin/users"
                    element={
                      <ProtectedRoute roles={['ADMIN']}>
                        <AdminUsersPage />
                      </ProtectedRoute>
                    }
                  />

                  {/* Fallback */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
              </ErrorBoundary>
            </Layout>
            <GeoTrustChatbot />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
