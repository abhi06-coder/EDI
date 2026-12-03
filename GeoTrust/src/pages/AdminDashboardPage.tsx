import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { applicationService } from '../services/applicationService';
import { Application, User } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const AdminDashboardPage: React.FC = () => {
  const [reports, setReports] = useState<{
    totalUsers: number;
    totalProperties: number;
    totalApplications: number;
    statusSummary: Record<string, number>;
  } | null>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [officers, setOfficers] = useState<User[]>([]);
  const [selectedOfficers, setSelectedOfficers] = useState<Record<string, string>>({});
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAdminData = async () => {
    try {
      const [reportsRes, logsRes, appsRes, usersRes] = await Promise.all([
        api.get('/admin/reports'),
        api.get('/admin/audit-logs'),
        applicationService.getApplications(undefined, 1, 50),
        api.get('/admin/users'),
      ]);
      if (reportsRes.data.data) setReports(reportsRes.data.data);
      if (logsRes.data.data) setAuditLogs(logsRes.data.data);
      if (appsRes.data) {
        setApplications(appsRes.data);
        const initial: Record<string, string> = {};
        appsRes.data.forEach((app) => {
          if (app.assignedOfficerId) initial[app.id] = app.assignedOfficerId;
        });
        setSelectedOfficers(initial);
      }
      if (usersRes.data.data) {
        setOfficers(
          usersRes.data.data.filter((u: User) => u.role === 'VERIFICATION_OFFICER')
        );
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleAssign = async (applicationId: string) => {
    const officerId = selectedOfficers[applicationId];
    if (!officerId) {
      alert('Please select a verification officer first.');
      return;
    }

    setAssigningId(applicationId);
    try {
      await applicationService.assignApplication(applicationId, officerId);
      setApplications((prev) =>
        prev.map((app) =>
          app.id === applicationId
            ? { ...app, assignedOfficerId: officerId, status: 'UNDER_REVIEW' }
            : app
        )
      );
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to assign application');
    } finally {
      setAssigningId(null);
    }
  };

  if (loading) return <LoadingSpinner message="Loading admin analytics..." />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">System Administration &amp; Analytics</h1>
        <p className="text-sm text-gray-500">
          Platform-wide statistics, application assignments, and audit trails
        </p>
      </div>

      {/* Aggregate Counts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-sm font-medium text-gray-500">Registered Users</span>
          <p className="text-4xl font-extrabold text-navy mt-2">{reports?.totalUsers || 0}</p>
        </div>
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-sm font-medium text-gray-500">Total Properties</span>
          <p className="text-4xl font-extrabold text-trust mt-2">{reports?.totalProperties || 0}</p>
        </div>
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <span className="text-sm font-medium text-gray-500">Total Applications</span>
          <p className="text-4xl font-extrabold text-purple-700 mt-2">{reports?.totalApplications || 0}</p>
        </div>
      </div>

      {/* Status Breakdown */}
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <h2 className="font-bold text-gray-900 text-base mb-4">Application Status Distribution</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
          {reports?.statusSummary &&
            Object.entries(reports.statusSummary).map(([status, count]) => (
              <div key={status} className="p-3 bg-gray-50 rounded-lg text-center border border-gray-100">
                <span className="text-xs font-semibold text-gray-500 block truncate">
                  {status.replace(/_/g, ' ')}
                </span>
                <span className="text-xl font-extrabold text-gray-900 mt-1 block">{count}</span>
              </div>
            ))}
        </div>
      </div>

      {/* Application Assignment Queue */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-gray-800">
              Application Assignment Queue ({applications.length})
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Assign submitted applications to a Verification Officer so they appear in their Review Queue
            </p>
          </div>
        </div>
        {applications.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            No verification applications submitted yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Reference</th>
                  <th className="px-6 py-3">Applicant</th>
                  <th className="px-6 py-3">Survey No.</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Assign Officer</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {applications.map((app) => (
                  <tr key={app.id} className="hover:bg-gray-50">
                    <td className="px-6 py-3 font-mono font-semibold text-gray-900">
                      {app.applicationNumber}
                    </td>
                    <td className="px-6 py-3">{app.applicant?.fullName || 'N/A'}</td>
                    <td className="px-6 py-3">{app.property?.surveyNumber || 'N/A'}</td>
                    <td className="px-6 py-3">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="px-6 py-3">
                      <select
                        value={selectedOfficers[app.id] || ''}
                        onChange={(e) =>
                          setSelectedOfficers({ ...selectedOfficers, [app.id]: e.target.value })
                        }
                        className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-trust"
                      >
                        <option value="">-- Select Officer --</option>
                        {officers.map((officer) => (
                          <option key={officer.id} value={officer.id}>
                            {officer.fullName} ({officer.email})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        disabled={assigningId === app.id || !selectedOfficers[app.id]}
                        onClick={() => handleAssign(app.id)}
                        className="px-3 py-1.5 bg-navy hover:bg-navy-light text-white text-xs font-semibold rounded-lg transition disabled:opacity-50"
                      >
                        {assigningId === app.id
                          ? 'Assigning...'
                          : app.assignedOfficerId
                          ? 'Reassign'
                          : 'Assign'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audit Logs Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-200">
          <h2 className="font-semibold text-gray-800">Security Audit Logs (Recent 100)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-600">
            <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3">Timestamp</th>
                <th className="px-6 py-3">Action</th>
                <th className="px-6 py-3">Entity</th>
                <th className="px-6 py-3">Entity ID</th>
                <th className="px-6 py-3">User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 font-mono text-xs">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3">{new Date(log.createdAt).toLocaleString()}</td>
                  <td className="px-6 py-3 font-semibold text-navy">{log.action}</td>
                  <td className="px-6 py-3">{log.entityType}</td>
                  <td className="px-6 py-3 truncate max-w-[120px]">{log.entityId || 'N/A'}</td>
                  <td className="px-6 py-3 font-sans">{log.user?.fullName || log.userId || 'System'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
