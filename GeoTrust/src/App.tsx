import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Layout } from './components/layout/Layout';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { PropertiesPage } from './pages/PropertiesPage';
import { AddPropertyPage } from './pages/AddPropertyPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { TrackApplicationPage } from './pages/TrackApplicationPage';
import { OfficerDashboardPage } from './pages/OfficerDashboardPage';
import { ReviewApplicationPage } from './pages/ReviewApplicationPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { RoadCorridorPage } from './pages/RoadCorridorPage';
import { AcquisitionPage } from './pages/AcquisitionPage';
import { TransfersPage } from './pages/TransfersPage';
import { ProfilePage } from './pages/ProfilePage';
import { LoadingSpinner } from './components/common/LoadingSpinner';
import { GeoTrustChatbot } from './components/ai/GeoTrustChatbot';

// Route guard for authenticated users
const ProtectedRoute: React.FC<{ children: React.ReactNode; roles?: string[] }> = ({
  children,
  roles,
}) => {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) return <LoadingSpinner message="Checking authentication..." />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (roles && user && !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              {/* Public */}
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Authenticated User */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/properties"
                element={
                  <ProtectedRoute roles={['USER', 'ADMIN']}>
                    <PropertiesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/properties/new"
                element={
                  <ProtectedRoute roles={['USER', 'ADMIN']}>
                    <AddPropertyPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/applications"
                element={
                  <ProtectedRoute roles={['USER', 'ADMIN']}>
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
                path="/officer/dashboard"
                element={
                  <ProtectedRoute roles={['VERIFICATION_OFFICER', 'ADMIN']}>
                    <OfficerDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/officer/applications/:id/review"
                element={
                  <ProtectedRoute roles={['VERIFICATION_OFFICER', 'ADMIN']}>
                    <ReviewApplicationPage />
                  </ProtectedRoute>
                }
              />

              {/* Road Alignment & RoW Corridor Analysis (legacy route preserved) */}
              <Route
                path="/roads"
                element={
                  <ProtectedRoute roles={['USER', 'VERIFICATION_OFFICER', 'ADMIN']}>
                    <RoadCorridorPage />
                  </ProtectedRoute>
                }
              />

              {/* Universal Government Land Acquisition & Compensation */}
              <Route
                path="/acquisitions"
                element={
                  <ProtectedRoute roles={['USER', 'VERIFICATION_OFFICER', 'ADMIN']}>
                    <AcquisitionPage />
                  </ProtectedRoute>
                }
              />

              {/* Ownership Transfer & Spatial Partitioning */}
              <Route
                path="/transfers"
                element={
                  <ProtectedRoute roles={['USER', 'VERIFICATION_OFFICER', 'ADMIN']}>
                    <TransfersPage />
                  </ProtectedRoute>
                }
              />

              {/* Profile & DigiLocker e-KYC */}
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
                path="/admin/dashboard"
                element={
                  <ProtectedRoute roles={['ADMIN']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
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
          </Layout>
          <GeoTrustChatbot />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
