import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const HomePage: React.FC = () => {
  const { isAuthenticated } = useAuth();

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-br from-navy to-navy-light text-white py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto text-center space-y-6">
          <span className="inline-block bg-trust/20 text-trust-light px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider border border-trust/30">
            Digital Land Governance Platform
          </span>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight">
            Transparent, Verifiable Land Records & Property Verification
          </h1>
          <p className="max-w-2xl mx-auto text-lg text-gray-300">
            GeoTrust centralizes property management, document audits, and multi-tier verification workflows backed by GIS mapping and complete audit trails.
          </p>
          <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="w-full sm:w-auto px-6 py-3 bg-trust hover:bg-trust-light font-semibold rounded-lg shadow-md transition"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="w-full sm:w-auto px-6 py-3 bg-trust hover:bg-trust-light font-semibold rounded-lg shadow-md transition"
                >
                  Create Free Account
                </Link>
                <Link
                  to="/login"
                  className="w-full sm:w-auto px-6 py-3 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-lg border border-white/20 transition"
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Feature Highlights */}
      <div className="max-w-6xl mx-auto py-16 px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-gray-900">Platform Capabilities</h2>
          <p className="mt-2 text-gray-600">Built to standardize land parcel management and verification</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="p-6 bg-gray-50 border border-gray-200 rounded-xl hover:shadow-md transition">
            <div className="text-3xl mb-4">🗺️</div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">GIS Mapping</h3>
            <p className="text-gray-600 text-sm">
              Visualize property boundaries with latitude/longitude spatial coordinates powered by OpenStreetMap & Leaflet.
            </p>
          </div>

          <div className="p-6 bg-gray-50 border border-gray-200 rounded-xl hover:shadow-md transition">
            <div className="text-3xl mb-4">📄</div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">Document Audit</h3>
            <p className="text-gray-600 text-sm">
              Upload and attach land records, deeds, and tax receipts (PDF, JPG, PNG up to 10MB) with strict access control.
            </p>
          </div>

          <div className="p-6 bg-gray-50 border border-gray-200 rounded-xl hover:shadow-md transition">
            <div className="text-3xl mb-4">⚖️</div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">Verified Lifecycle</h3>
            <p className="text-gray-600 text-sm">
              Multi-stage officer review lifecycle with complete audit history from SUBMITTED to APPROVED or REJECTED.
            </p>
          </div>
        </div>

        {/* Disclaimer alert */}
        <div className="mt-14 p-4 bg-amber-50 border-l-4 border-amber-400 rounded-r-lg">
          <div className="flex">
            <div className="text-amber-500 font-bold mr-3">⚠️</div>
            <div className="text-xs text-amber-800">
              <span className="font-semibold">Notice:</span> GeoTrust is a technical supporting system for property verification workflows and record management. It does not establish legal ownership or issue statutory land titles.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
