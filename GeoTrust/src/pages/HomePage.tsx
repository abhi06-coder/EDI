import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const HomePage: React.FC = () => {
  const { isAuthenticated } = useAuth();

  return (
    <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-br from-navy via-navy to-navy-light text-white py-20 px-6 sm:px-10">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <span className="inline-flex items-center gap-1.5 bg-trust/20 text-emerald-200 px-3.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wider border border-trust/40">
            Digital Land Governance Platform
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Transparent, Verifiable Land Records &amp; Property Verification
          </h1>
          <p className="max-w-2xl mx-auto text-base sm:text-lg text-gray-300 leading-relaxed">
            GeoTrust centralizes property parcel management, document audits, and multi-tier verification workflows backed by interactive GIS mapping and complete audit trails.
          </p>
          <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="w-full sm:w-auto px-7 py-3 bg-trust hover:bg-trust-light font-semibold rounded-xl shadow-md transition"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="w-full sm:w-auto px-7 py-3 bg-trust hover:bg-trust-light font-semibold rounded-xl shadow-md transition"
                >
                  Create Citizen Account
                </Link>
                <Link
                  to="/login"
                  className="w-full sm:w-auto px-7 py-3 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl border border-white/20 transition"
                >
                  Sign In (All Roles)
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Feature Highlights */}
      <div className="max-w-6xl mx-auto py-16 px-6 sm:px-10">
        <div className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
            Platform Capabilities
          </h2>
          <p className="mt-2 text-gray-500 text-sm sm:text-base">
            Built to standardize land parcel management and multi-role verification
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 bg-gray-50/80 border border-gray-200/80 rounded-2xl hover:shadow-md transition">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-trust flex items-center justify-center mb-4">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-2">GIS Mapping</h3>
            <p className="text-gray-600 text-sm leading-relaxed">
              Visualize property parcels with latitude/longitude spatial coordinates powered by OpenStreetMap &amp; Leaflet.
            </p>
          </div>

          <div className="p-6 bg-gray-50/80 border border-gray-200/80 rounded-2xl hover:shadow-md transition">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center mb-4">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-2">Document Audit</h3>
            <p className="text-gray-600 text-sm leading-relaxed">
              Upload and attach land records, deeds, and tax receipts (PDF, JPG, PNG up to 10 MB) with strict access control.
            </p>
          </div>

          <div className="p-6 bg-gray-50/80 border border-gray-200/80 rounded-2xl hover:shadow-md transition">
            <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center mb-4">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-2">Verified Lifecycle</h3>
            <p className="text-gray-600 text-sm leading-relaxed">
              Multi-stage officer review lifecycle with complete audit history from SUBMITTED to APPROVED or REJECTED.
            </p>
          </div>
        </div>

        {/* Disclaimer alert */}
        <div className="mt-12 p-4 bg-amber-50/80 border border-amber-200 border-l-4 border-l-amber-400 rounded-xl">
          <p className="text-xs text-amber-900 leading-relaxed">
            <span className="font-semibold">Notice:</span> GeoTrust is a technical supporting system for property verification workflows and record management. It does not establish legal ownership or issue statutory land titles.
          </p>
        </div>
      </div>
    </div>
  );
};
