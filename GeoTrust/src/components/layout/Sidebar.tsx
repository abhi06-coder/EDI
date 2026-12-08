import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GeoTrustLogo } from '../common/GeoTrustLogo';

export const Sidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const role = user?.role;

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 px-gutter-md py-2.5 rounded-full font-label text-label-lg transition-colors duration-state-change whitespace-nowrap ${
      isActive
        ? 'bg-mint-emerald text-on-mint-emerald shadow-sm'
        : 'text-on-forest-slate/80 hover:text-on-forest-slate hover:bg-on-forest-slate/10'
    }`;

  const getInitials = (name?: string) => {
    if (!name) return 'GT';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const roleBadgeLabel =
    role === 'VERIFICATION_OFFICER' ? 'OFFICER' : role || 'USER';

  return (
    <aside className="w-full lg:w-[250px] shrink-0 bg-forest-slate text-on-forest-slate lg:rounded-r-xl p-gutter-lg lg:pb-24 flex flex-col justify-between gap-gutter-xl shadow-[8px_0_30px_-12px_rgba(15,41,46,0.28)] print:hidden">
      <div className="flex flex-col gap-gutter-xl">
        {/* Brand Header */}
        <Link
          to="/"
          className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-luminous-mint rounded-md"
        >
          <GeoTrustLogo variant="dark-surface" className="w-8 h-8" />
          <div className="flex flex-col">
            <span className="font-display text-title-md text-on-forest-slate tracking-tight">
              GeoTrust
            </span>
            <span className="font-label text-label-sm text-luminous-mint">
              Land Governance
            </span>
          </div>
        </Link>

        {/* Strict Role-Scoped Navigation */}
        <div className="flex flex-col gap-gutter-sm">
          <nav
            aria-label="Workspace navigation"
            className="flex flex-row lg:flex-col flex-wrap gap-gutter-xs"
          >
            {role === 'USER' && (
              <>
                <span className="w-full px-gutter-md font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                  Citizen Portal
                </span>
                <NavLink to="/dashboard" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    dashboard
                  </span>
                  <span>Dashboard</span>
                </NavLink>
                <NavLink to="/properties" end className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    home_work
                  </span>
                  <span>My Properties</span>
                </NavLink>
                <NavLink to="/properties/add" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    add_location_alt
                  </span>
                  <span>+ Add Property</span>
                </NavLink>
                <NavLink to="/applications" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    assignment
                  </span>
                  <span>My Applications</span>
                </NavLink>
                <NavLink to="/building-permissions" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    domain_add
                  </span>
                  <span>Building Permissions</span>
                </NavLink>
                <NavLink to="/acquisitions" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    account_balance
                  </span>
                  <span>Govt Acquisitions</span>
                </NavLink>
                <NavLink to="/verify-land" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    travel_explore
                  </span>
                  <span>Public Title Search</span>
                </NavLink>
                <NavLink to="/ledger" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    link
                  </span>
                  <span>Blockchain Ledger</span>
                </NavLink>
                <NavLink to="/profile" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    verified_user
                  </span>
                  <span>Profile &amp; DigiLocker</span>
                </NavLink>
              </>
            )}

            {role === 'VERIFICATION_OFFICER' && (
              <>
                <span className="w-full px-gutter-md font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                  Officer Portal
                </span>
                <NavLink to="/officer" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    fact_check
                  </span>
                  <span>Verification Queue</span>
                </NavLink>
                <NavLink to="/building-permissions" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    domain_verification
                  </span>
                  <span>Bandhkam Scrutiny</span>
                </NavLink>
                <NavLink to="/acquisitions" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    account_balance
                  </span>
                  <span>Govt Acquisitions</span>
                </NavLink>
                <NavLink to="/verify-land" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    travel_explore
                  </span>
                  <span>Public Title Search</span>
                </NavLink>
                <NavLink to="/ledger" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    link
                  </span>
                  <span>Blockchain Ledger</span>
                </NavLink>
                <NavLink to="/profile" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    verified_user
                  </span>
                  <span>Profile &amp; DigiLocker</span>
                </NavLink>
              </>
            )}

            {role === 'ADMIN' && (
              <>
                <span className="w-full px-gutter-md font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                  Administration
                </span>
                <NavLink to="/admin" end className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    analytics
                  </span>
                  <span>Admin Governance</span>
                </NavLink>
                <NavLink to="/admin/users" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    manage_accounts
                  </span>
                  <span>Users &amp; Roles</span>
                </NavLink>
                <NavLink to="/acquisitions" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    account_balance
                  </span>
                  <span>Govt Acquisitions</span>
                </NavLink>
                <NavLink to="/building-permissions" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    domain_verification
                  </span>
                  <span>Bandhkam Sanctions</span>
                </NavLink>
                <NavLink to="/verify-land" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    travel_explore
                  </span>
                  <span>Public Title Search</span>
                </NavLink>
                <NavLink to="/ledger" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    link
                  </span>
                  <span>Blockchain Ledger</span>
                </NavLink>
                <NavLink to="/profile" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    verified_user
                  </span>
                  <span>Profile &amp; DigiLocker</span>
                </NavLink>
              </>
            )}
          </nav>
        </div>
      </div>

      {/* User Profile Badge + Logout */}
      <div className="flex items-center justify-between gap-gutter-sm p-2.5 rounded-md bg-on-forest-slate/10 border border-on-forest-slate/15">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-mint-emerald text-on-mint-emerald flex items-center justify-center shrink-0">
            <span className="font-label text-label-sm font-bold">
              {getInitials(user?.fullName)}
            </span>
          </div>
          <div className="min-w-0">
            <p className="font-label text-label-sm text-on-forest-slate truncate">
              {user?.fullName || 'GeoTrust User'}
            </p>
            <p className="font-mono text-mono-sm text-luminous-mint">
              {roleBadgeLabel}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          aria-label="Logout"
          title="Logout"
          className="w-8 h-8 rounded-full flex items-center justify-center text-on-forest-slate/80 hover:text-on-forest-slate hover:bg-on-forest-slate/15 transition-colors shrink-0"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            logout
          </span>
        </button>
      </div>
    </aside>
  );
};
