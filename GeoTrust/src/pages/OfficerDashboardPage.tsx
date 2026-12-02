import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { applicationService } from '../services/applicationService';
import { Application } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const OfficerDashboardPage: React.FC = () => {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAssignedApps();
  }, []);

  const fetchAssignedApps = async () => {
    try {
      const res = await applicationService.getOfficerApplications();
      if (res.data) setApplications(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <LoadingSpinner message="Loading assigned applications..." />;

  const pendingReviews = applications.filter(
    (a) => a.status === 'UNDER_REVIEW' || a.status === 'SUBMITTED' || a.status === 'RESUBMITTED'
  );

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Officer Verification Queue</h1>
          <p className="text-sm text-gray-500">Applications assigned to your jurisdiction for review</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-sm font-medium text-gray-500">Assigned Total</span>
          <p className="text-3xl font-extrabold text-navy mt-1">{applications.length}</p>
        </div>
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-sm font-medium text-gray-500">Pending Review</span>
          <p className="text-3xl font-extrabold text-amber-600 mt-1">{pendingReviews.length}</p>
        </div>
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-sm font-medium text-gray-500">Completed Reviews</span>
          <p className="text-3xl font-extrabold text-emerald-600 mt-1">
            {applications.length - pendingReviews.length}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-200">
          <h2 className="font-semibold text-gray-800">Assigned Applications ({applications.length})</h2>
        </div>

        {applications.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            No applications are currently assigned to your account.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">App Reference</th>
                  <th className="px-6 py-3">Applicant</th>
                  <th className="px-6 py-3">Survey No.</th>
                  <th className="px-6 py-3">District</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {applications.map((app) => (
                  <tr key={app.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-mono font-semibold text-gray-900">
                      {app.applicationNumber}
                    </td>
                    <td className="px-6 py-4">{app.applicant?.fullName || 'N/A'}</td>
                    <td className="px-6 py-4">{app.property?.surveyNumber || 'N/A'}</td>
                    <td className="px-6 py-4">{app.property?.district || 'N/A'}</td>
                    <td className="px-6 py-4">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        to={`/officer/applications/${app.id}/review`}
                        className="px-3 py-1.5 bg-navy hover:bg-navy-light text-white rounded text-xs font-semibold shadow-sm transition"
                      >
                        Inspect & Review →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
