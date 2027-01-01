import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/auth/ProtectedRoute';
import ErrorBoundary from './components/common/ErrorBoundary';
import Layout from './components/common/Layout';
import LandingPage from './pages/LandingPage';

const TrackingPage = lazy(() => import('./pages/TrackingPage'));
const TransparencyPage = lazy(() => import('./pages/TransparencyPage'));
const OperationsPage = lazy(() => import('./pages/OperationsPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const RecoveryPage = lazy(() => import('./pages/RecoveryPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const MapPage = lazy(() => import('./pages/MapPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const ReportIssuePage = lazy(() => import('./pages/ReportIssuePage'));

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Layout>
          <Suspense fallback={<p role="status" className="p-6 text-center text-sm text-slate-400">Loading...</p>}>
            <Routes>
              <Route path="/track/:code" element={<TrackingPage />} />
              <Route path="/transparency" element={<TransparencyPage />} />
              <Route path="/" element={<LandingPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/map" element={<MapPage />} />
              <Route path="/forgot-password" element={<RecoveryPage key="forgot" />} />
              <Route path="/reset-password" element={<RecoveryPage key="reset" reset />} />
              <Route path="/login" element={<AuthPage initialMode="login" />} />
              <Route path="/signup" element={<AuthPage initialMode="signup" />} />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/report"
                element={
                  <ProtectedRoute>
                    <ReportIssuePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requireAdmin>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/operations" element={<ProtectedRoute><OperationsPage /></ProtectedRoute>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Layout>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
