import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { applicationService } from '../services/applicationService';
import { Application, User } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

const STATUS_PILL_STYLES: Record<string, { pill: string; dot: string }> = {
  UNDER_REVIEW: {
    pill: 'bg-soft-sky dark:bg-soft-sky/15 border-on-soft-sky/15 dark:border-soft-sky/25 text-on-soft-sky dark:text-soft-sky',
    dot: 'bg-on-soft-sky dark:bg-soft-sky',
  },
  APPROVED: {
    pill: 'bg-soft-sage dark:bg-luminous-mint/15 border-deep-emerald/15 dark:border-luminous-mint/25 text-on-soft-sage dark:text-luminous-mint',
    dot: 'bg-deep-emerald dark:bg-luminous-mint',
  },
  RESUBMITTED: {
    pill: 'bg-soft-indigo dark:bg-soft-indigo/15 border-on-soft-indigo/15 dark:border-soft-indigo/25 text-on-soft-indigo dark:text-soft-indigo',
    dot: 'bg-on-soft-indigo dark:bg-soft-indigo',
  },
  SUBMITTED: {
    pill: 'bg-warm-sand dark:bg-warm-gold/15 border-on-warm-sand/15 dark:border-warm-gold/25 text-on-warm-sand dark:text-warm-gold',
    dot: 'bg-on-warm-sand dark:bg-warm-gold',
  },
  ADDITIONAL_INFO_REQUIRED: {
    pill: 'bg-warm-sand dark:bg-warm-gold/20 border-warm-gold/40 text-on-warm-sand dark:text-warm-gold',
    dot: 'bg-on-warm-sand dark:bg-warm-gold',
  },
  REJECTED: {
    pill: 'bg-soft-coral dark:bg-soft-coral/15 border-on-soft-coral/25 text-on-soft-coral dark:text-soft-coral',
    dot: 'bg-on-soft-coral dark:bg-soft-coral',
  },
};

export const AdminDashboardPage: React.FC = () => {
  const { showToast } = useToast();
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
  const [assignToast, setAssignToast] = useState<string | null>(null);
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

  const handleAssign = async (applicationId: string, applicationNumber: string) => {
    const officerId = selectedOfficers[applicationId];
    if (!officerId) {
      showToast('Please select a verification officer first.', 'warning');
      return;
    }

    setAssigningId(applicationId);
    setAssignToast(null);
    try {
      await applicationService.assignApplication(applicationId, officerId);
      setApplications((prev) =>
        prev.map((app) =>
          app.id === applicationId
            ? { ...app, assignedOfficerId: officerId, status: 'UNDER_REVIEW' }
            : app
        )
      );
      setAssignToast(`${applicationNumber} officer assignment updated`);
      showToast(`${applicationNumber} assigned successfully.`, 'success');
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to assign application', 'error');
    } finally {
      setAssigningId(null);
    }
  };

  if (loading) return <LoadingSpinner message="Loading admin analytics..." />;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            System Analytics
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Platform-wide statistics, application assignments, and audit trails
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline self-start sm:self-auto">
          <span className="w-2 h-2 rounded-full bg-mint-emerald dark:bg-luminous-mint animate-pulse" aria-hidden="true" />
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            GOVERNANCE SYNC: LIVE
          </span>
        </div>
      </header>

      {/* Top 3 KPI Bento Cards */}
      <section aria-label="Platform statistics" className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
        <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Registered Users
            </span>
            <span className="font-display text-display-xl-mobile md:text-display-xl text-forest-slate dark:text-dark-on-surface tabular-nums">
              {reports?.totalUsers || 0}
            </span>
          </div>
          <div className="w-12 h-12 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline flex items-center justify-center text-forest-slate dark:text-dark-on-surface shrink-0">
            <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
              group
            </span>
          </div>
        </article>

        <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Properties
            </span>
            <span className="font-display text-display-xl-mobile md:text-display-xl text-deep-emerald dark:text-luminous-mint tabular-nums">
              {reports?.totalProperties || 0}
            </span>
          </div>
          <div className="w-12 h-12 rounded-lg bg-soft-sage dark:bg-luminous-mint/15 flex items-center justify-center text-deep-emerald dark:text-luminous-mint shrink-0">
            <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
              domain
            </span>
          </div>
        </article>

        <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Applications
            </span>
            <span className="font-display text-display-xl-mobile md:text-display-xl text-on-soft-indigo dark:text-soft-indigo tabular-nums">
              {reports?.totalApplications || 0}
            </span>
          </div>
          <div className="w-12 h-12 rounded-lg bg-soft-indigo dark:bg-soft-indigo/15 flex items-center justify-center text-on-soft-indigo dark:text-soft-indigo shrink-0">
            <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
              description
            </span>
          </div>
        </article>
      </section>

      {/* Application Status Distribution */}
      <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Application Status Distribution
          </h2>
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {reports?.totalApplications || 0} TOTAL
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-gutter-md">
          {reports?.statusSummary && Object.keys(reports.statusSummary).length > 0 ? (
            Object.entries(reports.statusSummary).map(([status, count]) => {
              const style = STATUS_PILL_STYLES[status] || {
                pill: 'bg-light-surface dark:bg-dark-surface border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface',
                dot: 'bg-mint-emerald',
              };
              return (
                <div
                  key={status}
                  className={`px-gutter-lg py-gutter-md rounded-full border flex items-center justify-between gap-gutter-sm ${style.pill}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dot}`} aria-hidden="true" />
                    <span className="font-mono text-mono-sm truncate">
                      {status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <span className="font-display text-title-lg tabular-nums shrink-0">{count}</span>
                </div>
              );
            })
          ) : (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No status metrics recorded yet.
            </p>
          )}
        </div>
      </section>

      {/* Application Assignment Queue */}
      <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Application Assignment Queue ({applications.length})
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Assign submitted applications to a Verification Officer so they appear in their Review Queue
            </p>
          </div>
          {assignToast && (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-soft-sage dark:bg-luminous-mint/15 text-on-soft-sage dark:text-luminous-mint font-label text-label-sm"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                check_circle
              </span>
              <span>{assignToast}</span>
            </span>
          )}
        </div>

        {applications.length === 0 ? (
          <div className="p-8 text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No verification applications submitted yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-light-outline dark:border-dark-outline">
                  <th
                    scope="col"
                    className="py-3 pr-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Reference
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Applicant
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Survey No.
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Assign Officer
                  </th>
                  <th
                    scope="col"
                    className="py-3 pl-gutter-md text-right font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline dark:divide-dark-outline">
                {applications.map((app) => (
                  <tr
                    key={app.id}
                    className="hover:bg-light-surface/70 dark:hover:bg-dark-surface/50 transition-colors"
                  >
                    <td className="py-gutter-md pr-gutter-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                      {app.applicationNumber}
                    </td>
                    <td className="py-gutter-md px-gutter-md font-body text-body-md text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                      {app.applicant?.fullName || 'N/A'}
                    </td>
                    <td className="py-gutter-md px-gutter-md font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                      {app.property?.surveyNumber || 'N/A'}
                    </td>
                    <td className="py-gutter-md px-gutter-md whitespace-nowrap">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="py-gutter-md px-gutter-md">
                      <select
                        aria-label={`Assign officer for ${app.applicationNumber}`}
                        value={selectedOfficers[app.id] || ''}
                        onChange={(e) =>
                          setSelectedOfficers({ ...selectedOfficers, [app.id]: e.target.value })
                        }
                        className="w-full min-w-[240px] rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-2 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
                      >
                        <option value="">-- Select Officer --</option>
                        {officers.map((officer) => (
                          <option key={officer.id} value={officer.id}>
                            {officer.fullName} ({officer.email})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-gutter-md pl-gutter-md text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={assigningId === app.id || !selectedOfficers[app.id]}
                        onClick={() => handleAssign(app.id, app.applicationNumber)}
                        className="px-gutter-md py-2 rounded-full bg-forest-slate dark:bg-dark-primary text-on-forest-slate dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity duration-state-change disabled:opacity-50"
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
      </section>

      {/* Security Audit Logs Table */}
      <section
        id="audit-trails"
        className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Security Audit Logs (Recent 100)
          </h2>
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            IMMUTABLE LEDGER
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline dark:border-dark-outline">
                <th
                  scope="col"
                  className="py-3 pr-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Timestamp
                </th>
                <th
                  scope="col"
                  className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Action
                </th>
                <th
                  scope="col"
                  className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Entity
                </th>
                <th
                  scope="col"
                  className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Entity ID
                </th>
                <th
                  scope="col"
                  className="py-3 pl-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  User
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline dark:divide-dark-outline font-mono text-mono-sm">
              {auditLogs.map((log) => (
                <tr
                  key={log.id}
                  className="hover:bg-light-surface/70 dark:hover:bg-dark-surface/50 transition-colors"
                >
                  <td className="py-3 pr-gutter-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-gutter-md text-deep-emerald dark:text-luminous-mint whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-3 px-gutter-md text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                    {log.entityType}
                  </td>
                  <td className="py-3 px-gutter-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-[140px]">
                    {log.entityId || 'N/A'}
                  </td>
                  <td className="py-3 pl-gutter-md font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    {log.user?.fullName || log.userId || 'System'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
