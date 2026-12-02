import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export const Sidebar: React.FC = () => {
  const { user } = useAuth();
  const role = user?.role;

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center px-4 py-2.5 text-sm font-medium rounded-lg transition-colors ${
      isActive
        ? 'bg-trust text-white shadow-sm'
        : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
    }`;

  return (
    <aside className="w-64 bg-white border-r border-gray-200 min-h-[calc(100vh-4rem)] p-4 flex flex-col justify-between">
      <div className="space-y-1">
        <div className="px-3 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">
          Navigation
        </div>

        {/* Common Dashboard */}
        <NavLink to="/dashboard" className={linkClass}>
          <span className="mr-3">📊</span> Dashboard
        </NavLink>

        {/* User / Citizen links */}
        {(role === 'USER' || role === 'ADMIN') && (
          <>
            <NavLink to="/properties" className={linkClass}>
              <span className="mr-3">🏡</span> My Properties
            </NavLink>
            <NavLink to="/properties/new" className={linkClass}>
              <span className="mr-3">➕</span> Add Property
            </NavLink>
            <NavLink to="/applications" className={linkClass}>
              <span className="mr-3">📑</span> My Applications
            </NavLink>
          </>
        )}

        {/* Officer Links */}
        {(role === 'VERIFICATION_OFFICER' || role === 'ADMIN') && (
          <>
            <div className="pt-4 px-3 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">
              Officer Portal
            </div>
            <NavLink to="/officer/dashboard" className={linkClass}>
              <span className="mr-3">⚖️</span> Review Queue
            </NavLink>
          </>
        )}

        {/* Admin Links */}
        {role === 'ADMIN' && (
          <>
            <div className="pt-4 px-3 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">
              Administration
            </div>
            <NavLink to="/admin/dashboard" className={linkClass}>
              <span className="mr-3">📈</span> System Analytics
            </NavLink>
            <NavLink to="/admin/users" className={linkClass}>
              <span className="mr-3">👥</span> User Management
            </NavLink>
          </>
        )}
      </div>

      <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-500">
        <p className="font-semibold text-gray-700">GeoTrust v0.1.0</p>
        <p className="mt-1">Supporting land verification platform</p>
      </div>
    </aside>
  );
};
