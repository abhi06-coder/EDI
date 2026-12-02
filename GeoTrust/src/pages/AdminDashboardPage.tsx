import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const AdminDashboardPage: React.FC = () => {
  const [reports, setReports] = useState<{
    totalUsers: number;
    totalProperties: number;
    totalApplications: number;
    statusSummary: Record<string, number>;
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAdminData = async () => {
    try {
      const [reportsRes, logsRes] = await Promise.all([
        api.get('/admin/reports'),
        api.get('/admin/audit-logs'),
      ]);
      if (reportsRes.data.data) setReports(reportsRes.data.data);
      if (logsRes.data.data) setAuditLogs(logsRes.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <LoadingSpinner message="Loading admin analytics..." />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">System Administration & Analytics</h1>
        <p className="text-sm text-gray-500">Platform-wide statistics, audit trails, and reporting</p>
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
                <span className="text-xs font-semibold text-gray-500 block truncate">{status.replace(/_/g, ' ')}</span>
                <span className="text-xl font-extrabold text-gray-900 mt-1 block">{count}</span>
              </div>
            ))}
        </div>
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
