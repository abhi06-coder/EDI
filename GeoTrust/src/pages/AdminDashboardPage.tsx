import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { applicationService } from '../services/applicationService';
import { documentService } from '../services/documentService';
import { propertyService } from '../services/propertyService';
import {
  Application,
  DocumentItem,
  RecommendedOfficerCandidate,
  SanctionedRegistryRecord,
  SanctionedRegistryResponse,
  User,
} from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { KycBadge } from '../components/common/KycBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { DocumentViewerModal } from '../components/common/DocumentViewerModal';
import { PropertyMap } from '../components/map/PropertyMap';
import { BulkPlotImportModal } from '../components/admin/BulkPlotImportModal';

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
  const [sanctionsData, setSanctionsData] =
    useState<SanctionedRegistryResponse | null>(null);
  const [sanctionFilter, setSanctionFilter] = useState<
    'ALL' | 'BANDHKAM' | 'GOVT' | 'NA'
  >('ALL');
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [loading, setLoading] = useState(true);

  // Admin Application Inspection & AI Regional Matching State
  const [inspectApp, setInspectApp] = useState<Application | null>(null);
  const [loadingInspect, setLoadingInspect] = useState(false);
  const [recommendations, setRecommendations] = useState<
    RecommendedOfficerCandidate[]
  >([]);
  const [overrideRemarks, setOverrideRemarks] = useState('');
  const [overriding, setOverriding] = useState(false);
  const [viewingDoc, setViewingDoc] = useState<DocumentItem | null>(null);
  const [reviewingDocId, setReviewingDocId] = useState<string | null>(null);
  const [encStatus, setEncStatus] = useState<
    'CLEAR' | 'BANK_MORTGAGE' | 'COURT_STAY'
  >('CLEAR');
  const [encAuthority, setEncAuthority] = useState('');
  const [encRemarks, setEncRemarks] = useState('');
  const [updatingEnc, setUpdatingEnc] = useState(false);

  const handleCloseDocModal = useCallback(() => {
    setViewingDoc(null);
  }, []);

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAdminData = async () => {
    try {
      const [reportsRes, logsRes, appsRes, usersRes, sanctionsRes] =
        await Promise.all([
          api.get('/admin/reports'),
          api.get('/admin/audit-logs'),
          applicationService.getApplications(undefined, 1, 50),
          api.get('/admin/users'),
          api.get('/admin/sanctions'),
        ]);
      if (reportsRes.data.data) setReports(reportsRes.data.data);
      if (logsRes.data.data) setAuditLogs(logsRes.data.data);
      if (sanctionsRes.data?.data) setSanctionsData(sanctionsRes.data.data);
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

  const handleOpenInspect = async (appId: string) => {
    setLoadingInspect(true);
    setOverrideRemarks('');
    setRecommendations([]);
    try {
      const [dossierRes, recRes] = await Promise.all([
        applicationService.getApplicationById(appId),
        api.get(`/admin/applications/${appId}/recommended-officers`),
      ]);
      if (dossierRes.success && dossierRes.data) {
        const dossier = dossierRes.data;
        setInspectApp(dossier);
        const curEnc = dossier.property?.encumbranceStatus;
        setEncStatus(
          curEnc === 'BANK_MORTGAGE' || curEnc === 'COURT_STAY'
            ? curEnc
            : 'CLEAR'
        );
        setEncAuthority(
          dossier.property?.encumbranceDetails?.authorityOrBank || ''
        );
        setEncRemarks(dossier.property?.encumbranceDetails?.remarks || '');
      }
      if (recRes.data?.data?.candidates) {
        setRecommendations(recRes.data.data.candidates);
      }
    } catch (err: any) {
      showToast(
        err.response?.data?.message || 'Failed to open application inspection',
        'error'
      );
    } finally {
      setLoadingInspect(false);
    }
  };

  const handleAssignRecommended = async (
    applicationId: string,
    applicationNumber: string,
    officerId: string
  ) => {
    setSelectedOfficers((prev) => ({ ...prev, [applicationId]: officerId }));
    setAssigningId(applicationId);
    try {
      await applicationService.assignApplication(applicationId, officerId);
      setApplications((prev) =>
        prev.map((a) =>
          a.id === applicationId
            ? { ...a, assignedOfficerId: officerId, status: 'UNDER_REVIEW' }
            : a
        )
      );
      setInspectApp((prev) =>
        prev && prev.id === applicationId
          ? { ...prev, assignedOfficerId: officerId, status: 'UNDER_REVIEW' }
          : prev
      );
      showToast(
        `${applicationNumber} assigned via regional jurisdiction match.`,
        'success'
      );
    } catch (err: any) {
      showToast(
        err.response?.data?.message || 'Failed to assign recommended officer',
        'error'
      );
    } finally {
      setAssigningId(null);
    }
  };

  const handleInspectDocumentReview = async (
    docId: string,
    reviewStatus: 'ACCEPTED' | 'REJECTED'
  ) => {
    setReviewingDocId(docId);
    try {
      const res = await documentService.reviewDocument(docId, reviewStatus);
      if (res.success && res.data) {
        setInspectApp((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            applicationDocuments: prev.applicationDocuments?.map((ad) =>
              ad.document.id === docId
                ? { ...ad, document: { ...ad.document, ...res.data } }
                : ad
            ),
          };
        });
        showToast(`Document marked ${reviewStatus}.`, 'success');
      }
    } catch (err: any) {
      showToast(
        err.response?.data?.message || 'Document review update failed.',
        'error'
      );
    } finally {
      setReviewingDocId(null);
    }
  };

  const handleAdminOverride = async (
    decision: 'APPROVED' | 'REJECTED' | 'ADDITIONAL_INFO_REQUIRED'
  ) => {
    if (!inspectApp) return;
    setOverriding(true);
    try {
      const res = await api.post(`/admin/applications/${inspectApp.id}/override`, {
        decision,
        remarks: overrideRemarks.trim() || undefined,
      });
      if (res.data?.success) {
        showToast(
          `Admin verdict applied: ${decision.replace(/_/g, ' ')}.`,
          'success'
        );
        await fetchAdminData();
        await handleOpenInspect(inspectApp.id);
      }
    } catch (err: any) {
      showToast(
        err.response?.data?.message || 'Admin verification override failed.',
        'error'
      );
    } finally {
      setOverriding(false);
    }
  };

  const handleAdminUpdateEncumbrance = async () => {
    if (!inspectApp?.property) return;
    setUpdatingEnc(true);
    try {
      const res = await propertyService.updateEncumbrance(inspectApp.property.id, {
        encumbranceStatus: encStatus,
        authorityOrBank: encAuthority.trim() || undefined,
        remarks: encRemarks.trim() || undefined,
      });
      if (res.success && res.data) {
        setInspectApp((prev) =>
          prev && prev.property
            ? {
                ...prev,
                property: {
                  ...prev.property,
                  encumbranceStatus: res.data!.encumbranceStatus,
                  encumbranceDetails: res.data!.encumbranceDetails,
                },
              }
            : prev
        );
        showToast(`Encumbrance status updated to ${encStatus}.`, 'success');
      }
    } catch (err: any) {
      showToast(
        err.response?.data?.message || 'Failed to update encumbrance lock.',
        'error'
      );
    } finally {
      setUpdatingEnc(false);
    }
  };

  if (loading) return <LoadingSpinner message="Loading admin analytics..." />;

  const filteredSanctions: SanctionedRegistryRecord[] = (
    sanctionsData?.sanctions || []
  ).filter((s) => sanctionFilter === 'ALL' || s.category === sanctionFilter);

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

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowBulkImportModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm hover:opacity-95"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              upload_file
            </span>
            <span>Bulk Import Plots (CSV / GeoJSON)</span>
          </button>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline">
            <span className="w-2 h-2 rounded-full bg-mint-emerald dark:bg-luminous-mint animate-pulse" aria-hidden="true" />
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              GOVERNANCE SYNC: LIVE
            </span>
          </div>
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
                            {officer.fullName}
                            {officer.assignedRegion ? ` [${officer.assignedRegion}]` : ''} (
                            {officer.email})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-gutter-md pl-gutter-md text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenInspect(app.id)}
                          className="px-3 py-2 rounded-full bg-soft-sage/75 dark:bg-luminous-mint/15 border border-mint-emerald/35 text-on-soft-sage dark:text-luminous-mint font-label text-label-sm hover:opacity-90"
                        >
                          Inspect &amp; Verify
                        </button>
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
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Sanctioned Registry Column & Filters */}
      <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Sanctioned Registry ({filteredSanctions.length})
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Unified ledger of sanctioned Bandhkam permits, published Government Awards, and Non-Agricultural (NA) plots
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter sanctions">
            {(
              [
                {
                  key: 'ALL',
                  label: `All Sanctions (${sanctionsData?.counts.ALL ?? 0})`,
                },
                {
                  key: 'BANDHKAM',
                  label: `Bandhkam Sanctions (${sanctionsData?.counts.BANDHKAM ?? 0})`,
                },
                {
                  key: 'GOVT',
                  label: `Govt Sanctions (${sanctionsData?.counts.GOVT ?? 0})`,
                },
                {
                  key: 'NA',
                  label: `NA Sanctions (${sanctionsData?.counts.NA ?? 0})`,
                },
              ] as const
            ).map((btn) => (
              <button
                key={btn.key}
                type="button"
                aria-pressed={sanctionFilter === btn.key}
                onClick={() => setSanctionFilter(btn.key)}
                className={`px-3.5 py-1.5 rounded-full font-label text-xs transition-colors ${
                  sanctionFilter === btn.key
                    ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint'
                    : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant hover:border-mint-emerald'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {filteredSanctions.length === 0 ? (
          <p className="py-6 text-center text-xs text-light-on-surface-variant">
            No sanctioned records found for this category yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-light-outline dark:border-dark-outline">
                  <th className="py-2.5 pr-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                    Reference / ULPIN
                  </th>
                  <th className="py-2.5 px-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                    Project / Parcel
                  </th>
                  <th className="py-2.5 px-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                    Applicant / Authority
                  </th>
                  <th className="py-2.5 px-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                    Sanction Category
                  </th>
                  <th className="py-2.5 px-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                    Status &amp; Date
                  </th>
                  <th className="py-2.5 pl-3 text-right font-label text-label-sm uppercase text-light-on-surface-variant">
                    Quick Inspect
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline dark:divide-dark-outline text-xs">
                {filteredSanctions.map((item) => (
                  <tr
                    key={`${item.category}-${item.id}`}
                    className="hover:bg-light-surface/70 dark:hover:bg-dark-surface/50"
                  >
                    <td className="py-3 pr-3 font-mono whitespace-nowrap">
                      <span className="font-bold block">{item.reference}</span>
                      {item.ulpin && (
                        <span className="text-[11px] text-deep-emerald dark:text-luminous-mint">
                          ULPIN: {item.ulpin}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-semibold block">{item.title}</span>
                      <span className="text-[11px] text-light-on-surface-variant">
                        {item.subtitle}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {item.applicantOrAuthority}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold border ${
                          item.category === 'BANDHKAM'
                            ? 'bg-soft-sage text-on-soft-sage border-mint-emerald/30'
                            : item.category === 'GOVT'
                            ? 'bg-soft-indigo text-on-soft-indigo border-on-soft-indigo/25'
                            : 'bg-warm-sand text-on-warm-sand border-warm-gold/40'
                        }`}
                      >
                        {item.category === 'BANDHKAM'
                          ? 'Bandhkam Sanction'
                          : item.category === 'GOVT'
                          ? 'Govt Sanction'
                          : 'NA Sanction'}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={item.status} />
                        <span className="font-mono text-[10px] text-light-on-surface-variant">
                          {new Date(item.sanctionedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      {item.category === 'BANDHKAM' ? (
                        <Link
                          to="/building-permissions"
                          className="px-3 py-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-label hover:border-mint-emerald"
                        >
                          Open Sanction
                        </Link>
                      ) : item.category === 'GOVT' ? (
                        <Link
                          to="/acquisitions"
                          className="px-3 py-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-label hover:border-mint-emerald"
                        >
                          View Award
                        </Link>
                      ) : item.applicationId ? (
                        <button
                          type="button"
                          onClick={() => handleOpenInspect(item.applicationId!)}
                          className="px-3 py-1 rounded-full bg-soft-sage/75 dark:bg-luminous-mint/15 border border-mint-emerald/35 text-on-soft-sage dark:text-luminous-mint font-label"
                        >
                          Inspect NA
                        </button>
                      ) : (
                        <Link
                          to={`/verify-land?q=${encodeURIComponent(item.ulpin || item.reference)}`}
                          className="px-3 py-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-label"
                        >
                          Public Card
                        </Link>
                      )}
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

      {/* Admin Application Inspection & Override Modal */}
      {(loadingInspect || inspectApp) && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1150] flex items-center justify-center p-3 sm:p-6 bg-forest-slate/75 backdrop-blur-sm overflow-y-auto"
          onClick={() => setInspectApp(null)}
        >
          <div
            className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-2xl p-gutter-lg flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            {loadingInspect && !inspectApp ? (
              <LoadingSpinner message="Loading full application dossier & regional officer matches..." />
            ) : inspectApp ? (
              <>
                <header className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-light-outline dark:border-dark-outline">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-title-md font-bold">
                        {inspectApp.applicationNumber}
                      </span>
                      <StatusBadge status={inspectApp.status} />
                      <StatusBadge
                        status={inspectApp.property?.encumbranceStatus || 'CLEAR'}
                      />
                    </div>
                    <p className="font-body text-xs text-light-on-surface-variant mt-1 flex flex-wrap items-center gap-1.5">
                      <span>
                        Applicant: {inspectApp.applicant?.fullName} (
                        {inspectApp.applicant?.email})
                      </span>
                      <KycBadge
                        verified={inspectApp.applicant?.isKycVerified}
                        compact
                      />
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectApp(null)}
                    className="w-8 h-8 rounded-full border border-light-outline-variant flex items-center justify-center hover:bg-light-surface"
                  >
                    &times;
                  </button>
                </header>

                {/* Regional Officer Recommendation Banner */}
                {recommendations.length > 0 && (
                  <div className="rounded-xl bg-soft-sage/45 dark:bg-luminous-mint/10 border border-mint-emerald/40 p-4 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-label text-xs font-semibold text-deep-emerald dark:text-luminous-mint flex items-center gap-1">
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            person_pin_circle
                          </span>
                          Regional Officer Recommendation
                        </span>
                        <p className="text-xs text-light-on-surface dark:text-dark-on-surface mt-0.5">
                          {recommendations[0].fullName} —{' '}
                          {recommendations[0].aiRecommendationReason}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={assigningId === inspectApp.id}
                        onClick={() =>
                          handleAssignRecommended(
                            inspectApp.id,
                            inspectApp.applicationNumber,
                            recommendations[0].officerId
                          )
                        }
                        className="px-4 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm shrink-0"
                      >
                        Assign Recommended Officer
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {recommendations.map((c) => (
                        <button
                          key={c.officerId}
                          type="button"
                          onClick={() =>
                            handleAssignRecommended(
                              inspectApp.id,
                              inspectApp.applicationNumber,
                              c.officerId
                            )
                          }
                          className="px-3 py-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-[11px] font-mono hover:border-mint-emerald"
                        >
                          {c.fullName} ({c.assignedRegion || 'Any'} •{' '}
                          {c.aiMatchScore}%)
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
                  {/* Left: Parcel + Map */}
                  <div className="flex flex-col gap-3">
                    <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline p-3 grid grid-cols-2 gap-2 text-xs font-mono">
                      <div>
                        <span className="text-light-on-surface-variant block">
                          Survey No.
                        </span>
                        <strong>{inspectApp.property?.surveyNumber}</strong>
                      </div>
                      <div>
                        <span className="text-light-on-surface-variant block">
                          14-Digit ULPIN
                        </span>
                        <strong>{inspectApp.property?.ulpin || 'Pending Mint'}</strong>
                      </div>
                      <div>
                        <span className="text-light-on-surface-variant block">
                          Location
                        </span>
                        <strong>
                          {[
                            inspectApp.property?.village,
                            inspectApp.property?.district,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </strong>
                      </div>
                      <div>
                        <span className="text-light-on-surface-variant block">
                          Area
                        </span>
                        <strong>
                          {inspectApp.property?.area}{' '}
                          {inspectApp.property?.areaUnit}
                        </strong>
                      </div>
                    </div>

                    {inspectApp.property && (
                      <PropertyMap
                        properties={[inspectApp.property]}
                        height="240px"
                        zoom={16}
                      />
                    )}
                  </div>

                  {/* Right: Documents + Officer History + Admin Override */}
                  <div className="flex flex-col gap-3 text-xs">
                    <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline p-3 flex flex-col gap-2">
                      <h4 className="font-headline text-title-sm">
                        Documents ({inspectApp.applicationDocuments?.length || 0})
                      </h4>
                      {inspectApp.applicationDocuments &&
                      inspectApp.applicationDocuments.length > 0 ? (
                        <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                          {inspectApp.applicationDocuments.map((ad) => (
                            <div
                              key={ad.document.id}
                              className="flex flex-wrap items-center justify-between gap-1.5 p-2 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline"
                            >
                              <span className="font-mono truncate max-w-[170px]" title={ad.document.note || ad.document.fileName}>
                                {ad.document.customLabel
                                  ? `${ad.document.customLabel} (${ad.document.fileName})`
                                  : ad.document.fileName}
                              </span>
                              <div className="flex items-center gap-1">
                                <StatusBadge status={ad.document.reviewStatus} />
                                <button
                                  type="button"
                                  onClick={() => setViewingDoc(ad.document)}
                                  className="px-2 py-0.5 rounded-full border border-light-outline-variant hover:border-mint-emerald"
                                >
                                  View / SHA-256
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewingDocId === ad.document.id}
                                  onClick={() =>
                                    handleInspectDocumentReview(
                                      ad.document.id,
                                      'ACCEPTED'
                                    )
                                  }
                                  className="px-2 py-0.5 rounded-full bg-soft-sage text-on-soft-sage"
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewingDocId === ad.document.id}
                                  onClick={() =>
                                    handleInspectDocumentReview(
                                      ad.document.id,
                                      'REJECTED'
                                    )
                                  }
                                  className="px-2 py-0.5 rounded-full bg-soft-coral text-on-soft-coral"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-light-on-surface-variant">
                          No documents attached.
                        </p>
                      )}
                    </div>

                    {/* Encumbrance Quick Lock Control */}
                    <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline p-3 flex flex-col gap-2">
                      <h4 className="font-headline text-title-sm">
                        Parcel Encumbrance Lock
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={encStatus}
                          onChange={(e) =>
                            setEncStatus(
                              e.target.value as
                                | 'CLEAR'
                                | 'BANK_MORTGAGE'
                                | 'COURT_STAY'
                            )
                          }
                          className="px-2.5 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant"
                        >
                          <option value="CLEAR">CLEAR</option>
                          <option value="BANK_MORTGAGE">BANK_MORTGAGE</option>
                          <option value="COURT_STAY">COURT_STAY</option>
                        </select>
                        <input
                          type="text"
                          value={encAuthority}
                          onChange={(e) => setEncAuthority(e.target.value)}
                          placeholder="Bank / Court"
                          className="px-2.5 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant"
                        />
                        <button
                          type="button"
                          disabled={updatingEnc}
                          onClick={handleAdminUpdateEncumbrance}
                          className="px-3 py-1.5 rounded-full bg-forest-slate text-white font-label font-semibold disabled:opacity-50"
                        >
                          {updatingEnc ? 'Saving...' : 'Update Lock'}
                        </button>
                      </div>
                    </div>

                    {/* Officer Scrutiny History */}
                    {inspectApp.verificationRecords &&
                      inspectApp.verificationRecords.length > 0 && (
                        <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline p-3 flex flex-col gap-1 max-h-28 overflow-y-auto">
                          <h4 className="font-headline text-title-sm">
                            Officer Scrutiny Remarks
                          </h4>
                          {inspectApp.verificationRecords.map((rec) => (
                            <p key={rec.id} className="text-[11px]">
                              <strong>{rec.officer?.fullName || 'Officer'}:</strong>{' '}
                              [{rec.decision}] {rec.remarks}
                            </p>
                          ))}
                        </div>
                      )}

                    {/* Admin Verification Override */}
                    <div className="rounded-xl bg-soft-sage/30 dark:bg-luminous-mint/5 border border-mint-emerald/35 p-3 flex flex-col gap-2">
                      <h4 className="font-headline text-title-sm">
                        Admin Verification Override
                      </h4>
                      <textarea
                        rows={2}
                        value={overrideRemarks}
                        onChange={(e) => setOverrideRemarks(e.target.value)}
                        placeholder="Administrative verification verdict remarks..."
                        className="w-full px-3 py-2 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant"
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={overriding}
                          onClick={() =>
                            handleAdminOverride('ADDITIONAL_INFO_REQUIRED')
                          }
                          className="px-3 py-1.5 rounded-full bg-warm-sand text-on-warm-sand font-label font-semibold"
                        >
                          Request Info
                        </button>
                        <button
                          type="button"
                          disabled={overriding}
                          onClick={() => handleAdminOverride('REJECTED')}
                          className="px-3 py-1.5 rounded-full bg-soft-coral text-on-soft-coral font-label font-semibold"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={overriding}
                          onClick={() => handleAdminOverride('APPROVED')}
                          className="px-4 py-1.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label font-semibold"
                        >
                          Approve Application
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      <DocumentViewerModal
        documentId={viewingDoc?.id || null}
        fileName={viewingDoc?.fileName}
        mimeType={viewingDoc?.mimeType}
        customLabel={viewingDoc?.customLabel}
        note={viewingDoc?.note}
        onClose={handleCloseDocModal}
      />

      <BulkPlotImportModal
        isOpen={showBulkImportModal}
        onClose={() => setShowBulkImportModal(false)}
        onSuccess={() => fetchAdminData()}
      />
    </div>
  );
};
