import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export const Navbar: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="bg-navy text-white shadow-md sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <div className="flex items-center space-x-3">
            <Link to="/" className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded bg-trust flex items-center justify-center font-bold text-lg text-white">
                G
              </div>
              <span className="font-bold text-xl tracking-wide">GeoTrust</span>
            </Link>
            <span className="hidden md:inline-block text-xs bg-navy-light text-gray-300 px-2 py-0.5 rounded border border-gray-700">
              Land Governance
            </span>
          </div>

          <div className="flex items-center space-x-4">
            {isAuthenticated ? (
              <>
                <div className="hidden sm:flex flex-col text-right">
                  <span className="text-sm font-semibold">{user?.fullName}</span>
                  <span className="text-xs text-gray-300 capitalize">{user?.role?.replace(/_/g, ' ')}</span>
                </div>
                <button
                  onClick={handleLogout}
                  className="bg-navy-light hover:bg-red-700 text-xs sm:text-sm font-medium py-1.5 px-3 rounded transition-colors"
                >
                  Logout
                </button>
              </>
            ) : (
              <div className="flex items-center space-x-2">
                <Link
                  to="/login"
                  className="text-sm font-medium text-gray-200 hover:text-white px-3 py-1.5 rounded transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="text-sm font-medium bg-trust hover:bg-trust-light text-white px-3.5 py-1.5 rounded transition shadow-sm"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
