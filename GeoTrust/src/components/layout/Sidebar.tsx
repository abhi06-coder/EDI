import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GeoTrustLogo } from '../common/GeoTrustLogo';

export const Sidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const role = user?.role;

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `w-full max-w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-left font-label text-label-lg transition-all duration-state-change overflow-hidden ${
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
    <aside className="w-full lg:w-64 shrink-0 bg-forest-slate text-on-forest-slate lg:rounded-r-xl py-5 lg:pb-24 flex flex-col justify-between gap-gutter-xl overflow-x-hidden shadow-[8px_0_30px_-12px_rgba(15,41,46,0.28)] print:hidden">
      <div className="w-full flex flex-col gap-gutter-xl">
        {/* Brand Header */}
        <Link
          to="/"
          className="px-5 flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-luminous-mint rounded-md"
        >
          <GeoTrustLogo variant="dark-surface" className="w-8 h-8 shrink-0" />
          <div className="flex flex-col min-w-0">
            <span className="font-display text-title-md text-on-forest-slate tracking-tight truncate">
              GeoTrust
            </span>
            <span className="font-label text-label-sm text-luminous-mint truncate">
              Land Governance
            </span>
          </div>
        </Link>

        {/* Strict Role-Scoped Navigation */}
        <div className="w-full flex flex-col gap-gutter-sm">
          <nav
            aria-label="Workspace navigation"
            className="w-full px-3 flex flex-col space-y-1"
          >
            {role === 'USER' && (
              <>
                <span className="w-full px-3.5 pb-1 font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                  Citizen Portal
                </span>
                <NavLink to="/dashboard" title="Dashboard" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    dashboard
                  </span>
                  <span className="min-w-0 flex-1 truncate">Dashboard</span>
                </NavLink>
                <NavLink to="/properties" end title="My Properties" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    home_work
                  </span>
                  <span className="min-w-0 flex-1 truncate">My Properties</span>
                </NavLink>
                <NavLink to="/properties/add" title="Add Property" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    add_location_alt
                  </span>
                  <span className="min-w-0 flex-1 truncate">+ Add Property</span>
                </NavLink>
                <NavLink to="/applications" title="My Applications" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    assignment
                  </span>
                  <span className="min-w-0 flex-1 truncate">My Applications</span>
                </NavLink>
                <NavLink to="/building-permissions" title="Building Permissions" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    domain_add
                  </span>
                  <span className="min-w-0 flex-1 truncate">Building Permissions</span>
                </NavLink>
                <NavLink to="/acquisitions" title="Govt Acquisitions" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    account_balance
                  </span>
                  <span className="min-w-0 flex-1 truncate">Govt Acquisitions</span>
                </NavLink>
                <NavLink to="/ledger" title="Blockchain Ledger" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    link
                  </span>
                  <span className="min-w-0 flex-1 truncate">Blockchain Ledger</span>
                </NavLink>
                <NavLink to="/profile" title="Profile & DigiLocker" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    verified_user
                  </span>
                  <span className="min-w-0 flex-1 truncate">Profile &amp; DigiLocker</span>
                </NavLink>
              </>
            )}

            {role === 'VERIFICATION_OFFICER' && (
              <>
                <span className="w-full px-3.5 pb-1 font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                  Officer Portal
                </span>
                <NavLink to="/officer" title="Verification Queue" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    fact_check
                  </span>
                  <span className="min-w-0 flex-1 truncate">Verification Queue</span>
                </NavLink>
                <NavLink to="/building-permissions" title="Bandhkam Scrutiny" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    domain_verification
                  </span>
                  <span className="min-w-0 flex-1 truncate">Bandhkam Scrutiny</span>
                </NavLink>
                <NavLink to="/acquisitions" title="Govt Acquisitions" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    account_balance
                  </span>
                  <span className="min-w-0 flex-1 truncate">Govt Acquisitions</span>
                </NavLink>
                <NavLink to="/ledger" title="Blockchain Ledger" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    link
                  </span>
                  <span className="min-w-0 flex-1 truncate">Blockchain Ledger</span>
                </NavLink>
                <NavLink to="/profile" title="Profile & DigiLocker" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    verified_user
                  </span>
                  <span className="min-w-0 flex-1 truncate">Profile &amp; DigiLocker</span>
                </NavLink>
              </>
            )}

            {role === 'ADMIN' && (
              <>
                <span className="w-full px-3.5 pb-1 font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                  Administration
                </span>
                <NavLink to="/admin" end title="Admin Governance" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    analytics
                  </span>
                  <span className="min-w-0 flex-1 truncate">Admin Governance</span>
                </NavLink>
                <NavLink to="/admin/users" title="Users & Roles" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    manage_accounts
                  </span>
                  <span className="min-w-0 flex-1 truncate">Users &amp; Roles</span>
                </NavLink>
                <NavLink to="/acquisitions" title="Govt Acquisitions" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    account_balance
                  </span>
                  <span className="min-w-0 flex-1 truncate">Govt Acquisitions</span>
                </NavLink>
                <NavLink to="/building-permissions" title="Bandhkam Sanctions" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    domain_verification
                  </span>
                  <span className="min-w-0 flex-1 truncate">Bandhkam Sanctions</span>
                </NavLink>
                <NavLink to="/verify-land" title="Title & ULPIN Registry Search" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    travel_explore
                  </span>
                  <span className="min-w-0 flex-1 truncate">ULPIN Registry Search</span>
                </NavLink>
                <NavLink to="/ledger" title="Blockchain Ledger" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    link
                  </span>
                  <span className="min-w-0 flex-1 truncate">Blockchain Ledger</span>
                </NavLink>
                <NavLink to="/profile" title="Profile & DigiLocker" className={linkClass}>
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    verified_user
                  </span>
                  <span className="min-w-0 flex-1 truncate">Profile &amp; DigiLocker</span>
                </NavLink>
              </>
            )}
          </nav>
        </div>
      </div>

      {/* User Profile Badge + Logout */}
      <div className="mx-3 flex items-center justify-between gap-gutter-sm p-2.5 rounded-md bg-on-forest-slate/10 border border-on-forest-slate/15">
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
