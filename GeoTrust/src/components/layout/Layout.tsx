import React, { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { ThemeToggle } from '../common/ThemeToggle';
import { NotificationBell } from '../common/NotificationBell';
import { KycBadge } from '../common/KycBadge';
import { useAuth } from '../../context/AuthContext';

interface LayoutProps {
  children: ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  const isAuthPage =
    location.pathname === '/login' || location.pathname === '/register';
  const isHomePage = location.pathname === '/';
  const showWorkspaceShell = isAuthenticated && !isAuthPage && !isHomePage;

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface transition-colors duration-theme-switch ease-theme-switch">
        {children}
        <ThemeToggle />
      </div>
    );
  }

  if (showWorkspaceShell) {
    return (
      <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface transition-colors duration-theme-switch ease-theme-switch">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <div className="w-full px-gutter-md md:px-gutter-xl pt-4 pb-1 flex items-center justify-end gap-3 max-w-7xl mx-auto">
            <KycBadge verified={user?.isKycVerified} compact />
            <NotificationBell />
          </div>
          <main className="flex-1 p-gutter-md md:px-gutter-xl md:pb-gutter-xl md:pt-3 pb-24 lg:pb-gutter-xl max-w-7xl w-full mx-auto min-w-0">
            {children}
          </main>
        </div>
        <ThemeToggle />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface transition-colors duration-theme-switch ease-theme-switch">
      <Navbar />
      <main className="flex-1 w-full pb-24">{children}</main>
      <ThemeToggle />
    </div>
  );
};
