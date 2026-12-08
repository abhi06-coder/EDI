import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authService } from '../services/authService';
import { GeoTrustLogo } from '../components/common/GeoTrustLogo';

export const RegisterPage: React.FC = () => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'USER' | 'VERIFICATION_OFFICER'>('USER');
  const [assignedRegion, setAssignedRegion] = useState('Pune');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await authService.register({
        fullName,
        email,
        password,
        phone: phone || undefined,
        role,
        assignedRegion:
          role === 'VERIFICATION_OFFICER' ? assignedRegion : undefined,
      });

      if (res.success) {
        navigate('/login', { state: { message: 'Registration successful! Please sign in.' } });
      } else {
        setError(res.message || 'Registration failed');
      }
    } catch (err: any) {
      const apiErrors = err.response?.data?.data;
      if (Array.isArray(apiErrors) && apiErrors.length > 0) {
        setError(apiErrors.map((item: any) => item.msg).join(', '));
      } else {
        setError(err.response?.data?.message || 'Registration failed');
      }
    } finally {
      setLoading(false);
    }
  };

  const chipClass = (active: boolean) =>
    `inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-label text-label-sm transition-colors ${
      active
        ? 'bg-soft-sage text-on-soft-sage dark:bg-luminous-mint/15 dark:text-luminous-mint border-mint-emerald/40'
        : 'bg-light-surface dark:bg-dark-surface border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant'
    }`;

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

        {/* 3-Step Onboarding Cards */}
        <div className="relative z-10 my-auto flex flex-col gap-gutter-md max-w-md mx-auto w-full">
          <div className="flex items-center gap-gutter-md p-gutter-md rounded-xl bg-dark-surface-container/80 border border-luminous-mint/25 shadow-sm">
            <div className="w-11 h-11 rounded-full bg-luminous-mint/20 border border-luminous-mint/40 text-luminous-mint flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(52,211,153,0.25)]">
              <span className="font-mono text-mono-sm tabular-nums">01</span>
            </div>
            <p className="font-headline text-title-md text-on-forest-slate">
              Register as Citizen or Verification Officer
            </p>
          </div>

          <div className="flex items-center gap-gutter-md p-gutter-md rounded-xl bg-dark-surface-container/80 border border-on-forest-slate/15 shadow-sm">
            <div className="w-11 h-11 rounded-full bg-luminous-mint/20 border border-luminous-mint/40 text-luminous-mint flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(52,211,153,0.25)]">
              <span className="font-mono text-mono-sm tabular-nums">02</span>
            </div>
            <p className="font-headline text-title-md text-on-forest-slate">
              Plot Land Parcels on GIS Map
            </p>
          </div>

          <div className="flex items-center gap-gutter-md p-gutter-md rounded-xl bg-dark-surface-container/80 border border-on-forest-slate/15 shadow-sm">
            <div className="w-11 h-11 rounded-full bg-luminous-mint/20 border border-luminous-mint/40 text-luminous-mint flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(52,211,153,0.25)]">
              <span className="font-mono text-mono-sm tabular-nums">03</span>
            </div>
            <p className="font-headline text-title-md text-on-forest-slate">
              Upload Deeds &amp; Track Officer Review
            </p>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-gutter-sm text-dark-on-surface-variant">
          <span className="material-symbols-outlined text-body-md text-luminous-mint" aria-hidden="true">
            verified_user
          </span>
          <span className="font-label text-label-sm">
            Encrypted citizen onboarding • Audit trail enabled
          </span>
        </div>
      </aside>

      {/* Right Registration Form */}
      <main className="flex items-center justify-center py-gutter-lg px-gutter-sm sm:px-gutter-lg">
        <div className="w-full max-w-[440px] rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_20px_50px_-15px_rgba(15,41,46,0.08)] dark:shadow-[0_20px_50px_-15px_rgba(0,0,0,0.45)] p-gutter-xl flex flex-col gap-gutter-lg">
          <header className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Create an Account
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Register to manage and verify property records.
            </p>
          </header>

          {error && (
            <div className="p-3 rounded bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/30 text-on-soft-coral dark:text-soft-coral font-body text-body-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Account Role
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRole('USER')}
                  className={`py-2 px-3 rounded-full border font-label text-xs transition-colors ${
                    role === 'USER'
                      ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint border-transparent shadow-sm'
                      : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant'
                  }`}
                >
                  Citizen (Landowner / Buyer)
                </button>
                <button
                  type="button"
                  onClick={() => setRole('VERIFICATION_OFFICER')}
                  className={`py-2 px-3 rounded-full border font-label text-xs transition-colors ${
                    role === 'VERIFICATION_OFFICER'
                      ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint border-transparent shadow-sm'
                      : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant'
                  }`}
                >
                  Verification Officer
                </button>
              </div>
            </div>

            {role === 'VERIFICATION_OFFICER' && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="reg-region"
                  className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Primary Jurisdiction Region
                </label>
                <select
                  id="reg-region"
                  value={assignedRegion}
                  onChange={(e) => setAssignedRegion(e.target.value)}
                  className="w-full px-gutter-md py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
                >
                  <option value="Pune">Pune</option>
                  <option value="Nashik">Nashik</option>
                  <option value="Mumbai">Mumbai</option>
                  <option value="Thane">Thane</option>
                  <option value="Nagpur">Nagpur</option>
                  <option value="Kolhapur">Kolhapur</option>
                  <option value="Chhatrapati Sambhajinagar">
                    Chhatrapati Sambhajinagar
                  </option>
                </select>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reg-name"
                className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Ramesh Patil"
                className="w-full px-gutter-md py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reg-email"
                className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-gutter-md py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reg-phone"
                className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Phone Number (Optional)
              </label>
              <input
                id="reg-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="w-full px-gutter-md py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label
                htmlFor="reg-password"
                className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Password
              </label>
              <div className="relative flex items-center">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 8 chars, 1 uppercase, 1 number"
                  className="w-full pl-gutter-md pr-12 py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 p-1 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>

              {/* Live Password Validation Check-Chips */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className={chipClass(hasMinLength)}>
                  <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                    check_circle
                  </span>
                  <span>8+ chars</span>
                </span>
                <span className={chipClass(hasUppercase)}>
                  <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                    check_circle
                  </span>
                  <span>1 uppercase</span>
                </span>
                <span className={chipClass(hasNumber)}>
                  <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                    check_circle
                  </span>
                  <span>1 number</span>
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-gutter-xs w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-3.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change ease-state-change hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-emerald disabled:opacity-50"
            >
              <span>{loading ? 'Creating Account...' : 'Register'}</span>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </form>

          <p className="text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Already registered?
            <Link
              to="/login"
              className="font-label text-label-sm text-deep-emerald dark:text-luminous-mint hover:underline ml-1"
            >
              Sign In
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
};
