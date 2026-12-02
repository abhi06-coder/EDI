import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { propertyService } from '../services/propertyService';
import { applicationService } from '../services/applicationService';
import { Property, Application } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { PropertyMap } from '../components/map/PropertyMap';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [properties, setProperties] = useState<Property[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [propsRes, appsRes] = await Promise.all([
          propertyService.getProperties(1, 5),
          applicationService.getApplications(undefined, 1, 5),
        ]);
        if (propsRes.data) setProperties(propsRes.data);
        if (appsRes.data) setApplications(appsRes.data);
      } catch (err) {
        console.error('Error fetching dashboard data', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  if (loading) {
    return <LoadingSpinner message="Loading dashboard data..." />;
  }

  return (
    <div className="space-y-8">
      {/* Welcome banner */}
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Welcome back, {user?.fullName}</h1>
          <p className="text-sm text-gray-500 mt-1">Here is a summary of your registered properties and applications.</p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/properties/new"
            className="px-4 py-2 bg-trust hover:bg-trust-light text-white text-sm font-semibold rounded-lg shadow-sm transition"
          >
            + Add Property
          </Link>
          <Link
            to="/applications"
            className="px-4 py-2 bg-navy hover:bg-navy-light text-white text-sm font-semibold rounded-lg shadow-sm transition"
          >
            Verification Requests
          </Link>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-sm font-medium text-gray-500">My Properties</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-navy">{properties.length}</span>
            <span className="text-xs text-gray-400">Total recorded</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-sm font-medium text-gray-500">Total Applications</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-trust">{applications.length}</span>
            <span className="text-xs text-gray-400">Submitted</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-sm font-medium text-gray-500">Approved</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-emerald-600">
              {applications.filter((a) => a.status === 'APPROVED').length}
            </span>
            <span className="text-xs text-gray-400">Verified</span>
          </div>
        </div>
      </div>

      {/* Map & Properties overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900 mb-4">GIS Property Map</h2>
          {properties.length > 0 ? (
            <PropertyMap properties={properties} height="320px" />
          ) : (
            <div className="h-80 flex flex-col items-center justify-center bg-gray-50 rounded-lg border border-dashed border-gray-300 text-gray-500 text-sm">
              <p>No properties mapped yet.</p>
              <Link to="/properties/new" className="mt-2 text-trust font-medium hover:underline">
                Register a new property with GPS coordinates
              </Link>
            </div>
          )}
        </div>

        {/* Recent Applications */}
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-900">Recent Applications</h2>
            <Link to="/applications" className="text-xs font-semibold text-trust hover:underline">
              View All →
            </Link>
          </div>

          {applications.length > 0 ? (
            <div className="divide-y divide-gray-100">
              {applications.map((app) => (
                <div key={app.id} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{app.applicationNumber}</p>
                    <p className="text-xs text-gray-500">
                      Survey: {app.property?.surveyNumber || 'N/A'} • {new Date(app.submittedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <StatusBadge status={app.status} />
                    <Link
                      to={`/applications/${app.id}/track`}
                      className="text-xs text-navy font-semibold hover:underline"
                    >
                      Track
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-gray-500 text-sm">
              <p>No verification applications yet.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
