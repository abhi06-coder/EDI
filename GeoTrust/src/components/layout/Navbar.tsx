import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GeoTrustLogo } from '../common/GeoTrustLogo';
import { NotificationBell } from '../common/NotificationBell';

export const Navbar: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname === '/';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const dashboardPath =
    user?.role === 'VERIFICATION_OFFICER'
      ? '/officer/dashboard'
      : user?.role === 'ADMIN'
      ? '/admin/dashboard'
      : '/dashboard';

  return (
    <div className="w-full px-gutter-md md:px-page-margin pt-5 sticky top-0 z-40">
      <header className="max-w-7xl mx-auto rounded-full bg-light-surface-container/90 dark:bg-dark-surface-container/90 backdrop-blur-md border border-light-outline dark:border-dark-outline shadow-[0_8px_30px_-10px_rgba(15,41,46,0.08)] dark:shadow-[0_8px_30px_-10px_rgba(0,0,0,0.45)] px-gutter-md md:px-gutter-lg py-2.5 flex items-center justify-between gap-gutter-sm md:gap-gutter-md">
        <Link
          to="/"
          className="flex items-center gap-gutter-sm shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-emerald rounded-full pr-gutter-xs"
        >
          <GeoTrustLogo variant="light" className="w-8 h-8" />
          <span className="font-display text-title-lg text-light-on-surface dark:text-dark-on-surface tracking-tight">
            GeoTrust
          </span>
        </Link>

        {isHome && (
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-gutter-xl">
            <a
              href="#gis-map"
              className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
            >
              GIS Map
            </a>
            <a
              href="#verification"
              className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
            >
              Verification
            </a>
            <a
              href="#audit-trail"
              className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
            >
              Audit Trail
            </a>
          </nav>
        )}

        <div className="flex items-center gap-gutter-sm md:gap-gutter-md shrink-0">
          {isAuthenticated ? (
            <>
              <NotificationBell />
              <Link
                to={dashboardPath}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5"
              >
                <span>Dashboard</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-on-soft-coral dark:hover:text-soft-coral px-3 py-1.5 rounded-full transition-colors"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="shrink-0 font-label text-label-lg text-light-on-surface dark:text-dark-on-surface hover:text-deep-emerald dark:hover:text-luminous-mint transition-colors duration-state-change px-gutter-xs md:px-gutter-sm py-gutter-xs"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="shrink-0 inline-flex items-center justify-center gap-gutter-xs px-3.5 md:px-gutter-md py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change ease-state-change hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-emerald"
              >
                <span>Get Started</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </>
          )}
        </div>
      </header>
    </div>
  );
};
