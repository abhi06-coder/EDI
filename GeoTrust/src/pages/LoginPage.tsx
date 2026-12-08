import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { Role } from '../types';
import { GeoTrustLogo } from '../components/common/GeoTrustLogo';

const ROLE_TABS: {
  role: Role;
  label: string;
  description: string;
  portalTitle: string;
  badgeText: string;
  metricsLabel: string;
  metricsValue: string;
  workflows: string[];
  icon: string;
}[] = [
  {
    role: 'USER',
    label: 'Citizen',
    description:
      'Manage your land parcels, track verification requests, and apply for building permissions',
    portalTitle: 'CITIZEN LANDOWNER PORTAL',
    badgeText: 'DigiLocker e-KYC & 14-Digit ULPIN',
    metricsLabel: 'Automated Protections',
    metricsValue: '7/12 • Bandhkam • RFCTLARR Claims',
    workflows: [
      'Plot GIS boundaries & detect overlaps live',
      'Upload labeled 7/12 extracts with SHA-256 hash',
      'Track Bandhkam CC/OC & acquisition payouts',
    ],
    icon: 'home_work',
  },
  {
    role: 'VERIFICATION_OFFICER',
    label: 'Officer',
    description:
      'Inspect assigned applications, verify acquisitions, and record verdicts',
    portalTitle: 'VERIFICATION OFFICER PORTAL',
    badgeText: 'Regional Jurisdiction & Encumbrance Shield',
    metricsLabel: 'Scrutiny Powers',
    metricsValue: 'GIS Audit • UDCPR DCR • Site Panchnama',
    workflows: [
      'Review document SHA-256 & mint 14-digit ULPIN',
      'Verify UDCPR FSI / setbacks & Plinth inspections',
      'Apply Bank/Court locks & approve acquisition payouts',
    ],
    icon: 'fact_check',
  },
  {
    role: 'ADMIN',
    label: 'Admin',
    description:
      'Manage users, roles, government land acquisitions, and audit logs',
    portalTitle: 'GOVERNANCE AUTHORITY PORTAL',
    badgeText: 'Permissioned Ledger & Regional Officer Match',
    metricsLabel: 'Authority Controls',
    metricsValue: 'Sanctions • RFCTLARR • Hash-Chain',
    workflows: [
      'Assign cases via Regional Officer jurisdiction matching',
      'Issue Bandhkam CC/OC & publish Govt Acquisitions',
      'Audit all user/officer logs & verify full ledger',
    ],
    icon: 'admin_panel_settings',
  },
];

export const LoginPage: React.FC = () => {
  const [selectedRole, setSelectedRole] = useState<Role>('USER');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const statusMessage = (location.state as { message?: string } | null)?.message;

  const activeIndex = ROLE_TABS.findIndex((t) => t.role === selectedRole);
  const activeTab = ROLE_TABS[activeIndex >= 0 ? activeIndex : 0];

  const handleRoleSelect = (role: Role) => {
    setSelectedRole(role);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await authService.login({
        email,
        password,
        expectedRole: selectedRole,
      });
      if (res.success && res.data) {
        login(res.data.accessToken, res.data.user);
        if (res.data.user.role === 'VERIFICATION_OFFICER') {
          navigate('/officer');
        } else if (res.data.user.role === 'ADMIN') {
          navigate('/admin');
        } else {
          navigate('/dashboard');
        }
      } else {
        setError(res.message || 'Login failed');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-[44fr_56fr] p-gutter-md lg:p-gutter-lg gap-gutter-lg pb-24 lg:pb-gutter-lg">
      {/* Left Visual Panel */}
      <aside className="relative overflow-hidden rounded-xl bg-forest-slate text-on-forest-slate p-gutter-xl pb-20 flex flex-col justify-between gap-gutter-xl shadow-[0_20px_50px_-15px_rgba(15,41,46,0.35)] min-h-[460px] lg:min-h-0">
        <svg
          className="absolute inset-0 w-full h-full opacity-10 pointer-events-none"
          viewBox="0 0 600 840"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <path d="M-40 180 C 120 120, 260 240, 420 160 C 520 110, 580 150, 640 120" stroke="#34D399" strokeWidth="1.5" />
          <path d="M-40 230 C 140 170, 280 290, 440 210 C 540 160, 590 200, 640 170" stroke="#34D399" strokeWidth="1" />
          <path d="M-40 620 C 100 560, 260 670, 400 590 C 500 530, 560 580, 640 540" stroke="#FFFFFF" strokeWidth="1.2" />
          <circle cx="480" cy="140" r="110" stroke="#34D399" strokeWidth="1" strokeDasharray="4 6" />
        </svg>

        {/* Top Bar */}
        <div className="relative z-10 flex items-center justify-between gap-gutter-md">
          <Link
            to="/"
            className="flex items-center gap-gutter-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-luminous-mint rounded-full"
          >
            <GeoTrustLogo variant="dark-surface" className="w-8 h-8" />
            <span className="font-display text-title-lg text-on-forest-slate tracking-tight">
              GeoTrust
            </span>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-on-forest-slate/10 hover:bg-on-forest-slate/15 text-on-forest-slate font-label text-label-sm border border-on-forest-slate/15 transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Home</span>
          </Link>
        </div>

        {/* Centerpiece Floating Spatial Widget — dynamically reflects selected role */}
        <div className="relative z-10 flex flex-col items-center justify-center my-auto py-gutter-lg">
          <div
            key={activeTab.role}
            className="w-full max-w-md rounded-xl bg-dark-surface-container/95 border border-luminous-mint/30 p-gutter-lg shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)] transition-all duration-300"
          >
            <div className="flex items-center justify-between gap-gutter-sm mb-gutter-md">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-luminous-mint/15 border border-luminous-mint/35 font-mono text-mono-sm text-luminous-mint tabular-nums">
                <span className="w-2 h-2 rounded-full bg-luminous-mint animate-pulse" aria-hidden="true" />
                <span>{activeTab.portalTitle}</span>
              </span>
              <span className="material-symbols-outlined text-title-lg text-luminous-mint" aria-hidden="true">
                {activeTab.icon}
              </span>
            </div>

            <div className="relative rounded-md overflow-hidden bg-dark-surface border border-dark-outline h-40 mb-gutter-md">
              <svg
                className="w-full h-full"
                viewBox="0 0 400 200"
                fill="none"
                preserveAspectRatio="xMidYMid slice"
                aria-label="Spatial GIS parcel verification illustration"
              >
                <g stroke="#1B3439" strokeWidth="1">
                  <line x1="0" y1="40" x2="400" y2="40" />
                  <line x1="0" y1="80" x2="400" y2="80" />
                  <line x1="0" y1="120" x2="400" y2="120" />
                  <line x1="0" y1="160" x2="400" y2="160" />
                  <line x1="80" y1="0" x2="80" y2="200" />
                  <line x1="160" y1="0" x2="160" y2="200" />
                  <line x1="240" y1="0" x2="240" y2="200" />
                  <line x1="320" y1="0" x2="320" y2="200" />
                </g>
                <path
                  d="M-10 155 C 90 135, 190 170, 290 130 C 340 110, 380 120, 410 105"
                  stroke="#10B981"
                  strokeOpacity="0.22"
                  strokeWidth="12"
                  strokeLinecap="round"
                />
                <polygon
                  points="145,52 248,44 268,118 160,132"
                  fill="#10B981"
                  fillOpacity="0.22"
                  stroke="#34D399"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                <circle cx="145" cy="52" r="3.5" fill="#0A1417" stroke="#34D399" strokeWidth="1.8" />
                <circle cx="248" cy="44" r="3.5" fill="#0A1417" stroke="#34D399" strokeWidth="1.8" />
                <circle cx="268" cy="118" r="3.5" fill="#0A1417" stroke="#34D399" strokeWidth="1.8" />
                <circle cx="160" cy="132" r="3.5" fill="#0A1417" stroke="#34D399" strokeWidth="1.8" />
              </svg>

              <div className="absolute top-[44%] left-[52%] -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                <span className="absolute w-9 h-9 rounded-full bg-luminous-mint/35 animate-ping" />
                <span className="relative w-4 h-4 rounded-full bg-luminous-mint border-2 border-dark-surface shadow-md" />
              </div>

              <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-forest-slate/90 border border-on-forest-slate/15">
                <span className="material-symbols-outlined text-body-sm text-luminous-mint" aria-hidden="true">
                  location_on
                </span>
                <span className="font-mono text-mono-sm text-on-forest-slate tabular-nums">
                  {activeTab.badgeText}
                </span>
              </div>
            </div>

            {/* Dynamic Role Workflow Preview */}
            <ul className="flex flex-col gap-1.5 mb-gutter-md text-xs text-on-forest-slate/90 font-body">
              {activeTab.workflows.map((wf) => (
                <li key={wf} className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-sm text-luminous-mint shrink-0 mt-0.5" aria-hidden="true">
                    check_circle
                  </span>
                  <span>{wf}</span>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between gap-gutter-sm px-1 pt-2 border-t border-white/10">
              <div>
                <p className="font-mono text-[11px] text-luminous-mint uppercase tracking-wider">
                  {activeTab.metricsLabel}
                </p>
                <p className="font-body text-xs text-dark-on-surface-variant">
                  {activeTab.metricsValue}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-on-forest-slate/10 font-label text-label-sm text-luminous-mint shrink-0">
                <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                  verified
                </span>
                <span>Strict RBAC</span>
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Feature Pills */}
        <div className="relative z-10 flex flex-wrap items-center gap-gutter-sm">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-on-forest-slate/10 border border-on-forest-slate/15 font-label text-label-sm text-on-forest-slate">
            <span className="material-symbols-outlined text-body-md text-luminous-mint" aria-hidden="true">
              key
            </span>
            <span>JWT Auth</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-on-forest-slate/10 border border-on-forest-slate/15 font-label text-label-sm text-on-forest-slate">
            <span className="material-symbols-outlined text-body-md text-luminous-mint" aria-hidden="true">
              admin_panel_settings
            </span>
            <span>RBAC Roles</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-on-forest-slate/10 border border-on-forest-slate/15 font-label text-label-sm text-on-forest-slate">
            <span className="material-symbols-outlined text-body-md text-luminous-mint" aria-hidden="true">
              history
            </span>
            <span>Audit Logged</span>
          </span>
        </div>
      </aside>

      {/* Right Form Area */}
      <main className="flex items-center justify-center py-gutter-lg px-gutter-sm sm:px-gutter-lg">
        <div className="w-full max-w-[440px] rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_20px_50px_-15px_rgba(15,41,46,0.08)] dark:shadow-[0_20px_50px_-15px_rgba(0,0,0,0.45)] p-gutter-xl flex flex-col gap-gutter-lg">
          <header className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Sign in to GeoTrust
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant min-h-[2.75rem]">
              {activeTab.description}
            </p>
          </header>

          {/* Interactive Segmented Role Switcher */}
          <div
            role="tablist"
            aria-label="Select account role"
            className="relative grid grid-cols-3 p-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline"
          >
            <span
              aria-hidden="true"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
              className="absolute top-1 left-1 w-[calc((100%-8px)/3)] h-9 rounded-full bg-forest-slate dark:bg-luminous-mint transition-transform duration-state-change ease-state-change"
            />
            {ROLE_TABS.map((tab) => {
              const isSelected = selectedRole === tab.role;
              return (
                <button
                  key={tab.role}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleRoleSelect(tab.role)}
                  className={`relative z-10 h-9 rounded-full font-label text-label-lg transition-colors duration-state-change ${
                    isSelected
                      ? 'text-on-forest-slate dark:text-on-luminous-mint'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {statusMessage && (
            <div className="p-3 rounded bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/30 text-on-soft-sage dark:text-luminous-mint font-body text-body-sm">
              {statusMessage}
            </div>
          )}

          {error && (
            <div className="p-3 rounded bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/30 text-on-soft-coral dark:text-soft-coral font-body text-body-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="login-email"
                className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-gutter-md py-3 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald transition"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="login-password"
                className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Password
              </label>
              <div className="relative flex items-center">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) =>
                    setCapsLockOn(e.getModifierState('CapsLock'))
                  }
                  onKeyUp={(e) =>
                    setCapsLockOn(e.getModifierState('CapsLock'))
                  }
                  placeholder="••••••••"
                  className="w-full pl-gutter-md pr-16 py-3 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 px-2 py-1 rounded font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              {capsLockOn && (
                <span className="inline-flex items-center gap-1 text-xs font-label text-on-warm-sand dark:text-warm-gold">
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    warning
                  </span>
                  <span>Caps Lock is ON</span>
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-gutter-xs w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-3.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change ease-state-change hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-emerald disabled:opacity-50"
            >
              <span>
                {loading ? 'Authenticating...' : `Sign In as ${activeTab.label}`}
              </span>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </form>

          <p className="text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Don&apos;t have an account?
            <Link
              to="/register"
              className="font-label text-label-sm text-deep-emerald dark:text-luminous-mint hover:underline ml-1"
            >
              Create Account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
};
