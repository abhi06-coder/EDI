import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { Role } from '../types';

const ROLE_TABS: {
  role: Role;
  label: string;
  description: string;
  demoEmail: string;
  badgeClass: string;
}[] = [
  {
    role: 'USER',
    label: 'Citizen',
    description: 'Manage your land parcels and track verification requests',
    demoEmail: 'citizen@geotrust.gov',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    role: 'VERIFICATION_OFFICER',
    label: 'Officer',
    description: 'Inspect assigned applications and record verification verdicts',
    demoEmail: 'officer@geotrust.gov',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    role: 'ADMIN',
    label: 'Admin',
    description: 'Manage users, roles, system reports, and security audit logs',
    demoEmail: 'admin@geotrust.gov',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
];

export const LoginPage: React.FC = () => {
  const [selectedRole, setSelectedRole] = useState<Role>('USER');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const activeTab = ROLE_TABS.find((t) => t.role === selectedRole)!;

  const handleRoleSelect = (role: Role) => {
    setSelectedRole(role);
    setError(null);
  };

  const handleDemoFill = (tab: (typeof ROLE_TABS)[number]) => {
    setSelectedRole(tab.role);
    setEmail(tab.demoEmail);
    setPassword('Password@123');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await authService.login({ email, password });
      if (res.success && res.data) {
        login(res.data.accessToken, res.data.user);
        if (res.data.user.role === 'VERIFICATION_OFFICER') {
          navigate('/officer/dashboard');
        } else if (res.data.user.role === 'ADMIN') {
          navigate('/admin/dashboard');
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
    <div className="min-h-[82vh] flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full bg-white p-8 rounded-2xl shadow-lg border border-gray-200/80">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="w-12 h-12 bg-gradient-to-br from-trust to-navy text-white font-bold text-2xl flex items-center justify-center rounded-xl mx-auto mb-3 shadow-sm">
            G
          </div>
          <h2 className="text-2xl font-bold text-gray-900 tracking-tight">Sign in to GeoTrust</h2>
          <p className="text-sm text-gray-500 mt-1.5 min-h-[2.5rem] flex items-center justify-center">
            {activeTab.description}
          </p>
        </div>

        {/* Role Selector Tabs */}
        <div className="grid grid-cols-3 gap-1.5 bg-gray-100 p-1 rounded-xl mb-6">
          {ROLE_TABS.map((tab) => (
            <button
              key={tab.role}
              type="button"
              onClick={() => handleRoleSelect(tab.role)}
              className={`py-2 px-2 text-xs font-semibold rounded-lg transition-all ${
                selectedRole === tab.role
                  ? 'bg-navy text-white shadow-sm'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-white/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={activeTab.demoEmail}
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-trust focus:border-transparent transition"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 pr-16 border border-gray-300 rounded-xl text-sm bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-trust focus:border-transparent transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-500 hover:text-navy"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-navy hover:bg-navy-light text-white font-semibold rounded-xl shadow-sm transition duration-150 disabled:opacity-50 text-sm mt-2"
          >
            {loading ? 'Authenticating...' : `Sign In as ${activeTab.label}`}
          </button>
        </form>

        {/* Quick-Fill Demo Accounts */}
        <div className="mt-6 pt-5 border-t border-gray-100">
          <p className="text-xs font-medium text-gray-400 text-center mb-2.5">
            Quick-fill seeded test credentials
          </p>
          <div className="grid grid-cols-3 gap-2">
            {ROLE_TABS.map((tab) => (
              <button
                key={tab.role}
                type="button"
                onClick={() => handleDemoFill(tab)}
                className={`py-1.5 px-2 text-xs font-semibold border rounded-lg transition hover:opacity-80 ${tab.badgeClass}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 text-center text-sm text-gray-600">
          Don't have an account?{' '}
          <Link to="/register" className="font-semibold text-trust hover:underline">
            Register as Citizen
          </Link>
        </div>
      </div>
    </div>
  );
};
