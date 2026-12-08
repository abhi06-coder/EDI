import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { applicationService } from '../services/applicationService';
import { propertyService } from '../services/propertyService';
import { Application, Property } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { PropertyMap } from '../components/map/PropertyMap';

const QUEUE_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'UNDER_REVIEW', label: 'Under Review' },
  { key: 'RESUBMITTED', label: 'Resubmitted' },
  { key: 'ADDITIONAL_INFO_REQUIRED', label: 'Info Required' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'REJECTED', label: 'Rejected' },
];

export const OfficerDashboardPage: React.FC = () => {
  const { confirm } = useToast();
  const [applications, setApplications] = useState<Application[]>([]);
  const [deletionRequests, setDeletionRequests] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<'APPLICATIONS' | 'DELETION_REQUESTS'>(
    'APPLICATIONS'
  );
  const [activeFilter, setActiveFilter] = useState('ALL');

  const [inspectedParcelId, setInspectedParcelId] = useState<string | null>(null);
  const [remarksById, setRemarksById] = useState<Record<string, string>>({});
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionBanner, setResolutionBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const [appsResult, deletionsResult] = await Promise.allSettled([
        applicationService.getOfficerApplications(),
        propertyService.getDeletionRequests(),
      ]);

      if (appsResult.status === 'fulfilled' && appsResult.value.data) {
        setApplications(appsResult.value.data);
      }
      if (deletionsResult.status === 'fulfilled' && deletionsResult.value.data) {
        setDeletionRequests(deletionsResult.value.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleResolveDeletion = async (
    prop: Property,
    action: 'APPROVE' | 'REJECT'
  ) => {
    if (action === 'APPROVE') {
      const confirmed = await confirm({
        title: 'Approve Parcel Deletion',
        message: `Approve deletion and permanently remove Survey ${prop.surveyNumber} (${prop.district})? This will also clear its GIS boundary and free the polygon area.`,
        confirmLabel: 'Approve & Delete Parcel',
        danger: true,
      });
      if (!confirmed) return;
    }

    setResolvingId(prop.id);
    setResolutionBanner(null);

    try {
      const remarks = remarksById[prop.id]?.trim() || undefined;
      const res = await propertyService.resolveDeletionRequest(prop.id, action, remarks);
      if (res.success) {
        setDeletionRequests((prev) => prev.filter((item) => item.id !== prop.id));
        if (inspectedParcelId === prop.id) setInspectedParcelId(null);

        if (action === 'APPROVE') {
          setApplications((prev) => prev.filter((app) => app.propertyId !== prop.id));
        }

        setResolutionBanner({
          type: 'success',
          text:
            action === 'APPROVE'
              ? `Approved deletion of Survey ${prop.surveyNumber}. Parcel record and GIS boundary have been removed.`
              : `Rejected deletion request for Survey ${prop.surveyNumber}. Citizen has been notified.`,
        });
      } else {
        setResolutionBanner({
          type: 'error',
          text: res.message || 'Could not resolve deletion request.',
        });
      }
    } catch (err: any) {
      setResolutionBanner({
        type: 'error',
        text: err.response?.data?.message || 'Error resolving deletion request.',
      });
    } finally {
      setResolvingId(null);
    }
  };

  const pendingReviews = useMemo(
    () =>
      applications.filter(
        (a) =>
          a.status === 'UNDER_REVIEW' ||
          a.status === 'SUBMITTED' ||
          a.status === 'RESUBMITTED' ||
          a.status === 'ADDITIONAL_INFO_REQUIRED'
      ),
    [applications]
  );

  const filteredApplications = useMemo(() => {
    if (activeFilter === 'ALL') return applications;
    return applications.filter((a) => a.status === activeFilter);
  }, [applications, activeFilter]);

  if (loading) return <LoadingSpinner message="Loading officer workspace..." />;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header */}
      <header className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          Verification Review Queue
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Inspect assigned land parcels, documents, GIS coordinates, and parcel deletion requests
        </p>
      </header>

      {/* 4 KPI Stat Cards */}
      <section
        aria-label="Officer queue metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch"
      >
        <article className="h-full rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Assigned Applications
            </span>
            <span className="font-display text-display-xl-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {applications.length}
            </span>
          </div>
          <div className="w-12 h-12 rounded-full bg-forest-slate/10 text-forest-slate dark:bg-dark-surface dark:text-dark-on-surface flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              assignment_ind
            </span>
          </div>
        </article>

        <article className="h-full rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Pending / In Review
            </span>
            <span className="font-display text-display-xl-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {pendingReviews.length}
            </span>
          </div>
          <div className="w-12 h-12 rounded-full bg-warm-sand text-on-warm-sand dark:bg-warm-gold/15 dark:text-warm-gold flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              pending_actions
            </span>
          </div>
        </article>

        <article className="h-full rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Completed Audits
            </span>
            <span className="font-display text-display-xl-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {applications.length - pendingReviews.length}
            </span>
          </div>
          <div className="w-12 h-12 rounded-full bg-soft-sage text-on-soft-sage dark:bg-luminous-mint/15 dark:text-luminous-mint flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              task_alt
            </span>
          </div>
        </article>

        <button
          type="button"
          onClick={() => setActiveSection('DELETION_REQUESTS')}
          className="h-full text-left rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline hover:border-[#F59E0B] shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex items-center justify-between gap-gutter-md transition-colors"
        >
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Parcel Deletion Requests
            </span>
            <span className="font-display text-display-xl-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {deletionRequests.length}
            </span>
          </div>
          <div className="w-12 h-12 rounded-full bg-soft-coral/70 text-on-soft-coral dark:bg-soft-coral/15 dark:text-soft-coral flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              delete_sweep
            </span>
          </div>
        </button>
      </section>

      {/* Top Workspace Section Tabs */}
      <div
        role="tablist"
        aria-label="Officer queue sections"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'APPLICATIONS'}
          onClick={() => setActiveSection('APPLICATIONS')}
          className={`inline-flex items-center gap-2 px-gutter-md py-2 rounded-full font-label text-label-lg transition-colors ${
            activeSection === 'APPLICATIONS'
              ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint shadow-sm'
              : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-mint-emerald'
          }`}
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            fact_check
          </span>
          <span>Verification Applications</span>
          <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-black/15 dark:bg-black/25 tabular-nums">
            {applications.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'DELETION_REQUESTS'}
          onClick={() => setActiveSection('DELETION_REQUESTS')}
          className={`inline-flex items-center gap-2 px-gutter-md py-2 rounded-full font-label text-label-lg transition-colors ${
            activeSection === 'DELETION_REQUESTS'
              ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint shadow-sm'
              : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-[#F59E0B]'
          }`}
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            delete_sweep
          </span>
          <span>Parcel Deletion Requests</span>
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-mono tabular-nums ${
              deletionRequests.length > 0
                ? 'bg-[#EF4444] text-white'
                : 'bg-black/15 dark:bg-black/25'
            }`}
          >
            {deletionRequests.length}
          </span>
        </button>
      </div>

      {resolutionBanner && (
        <div
          role="status"
          className={`rounded-xl px-gutter-md py-3 border flex items-center justify-between gap-3 font-body text-body-sm ${
            resolutionBanner.type === 'success'
              ? 'bg-soft-sage/75 dark:bg-luminous-mint/15 border-mint-emerald/40 text-on-soft-sage dark:text-luminous-mint'
              : 'bg-soft-coral dark:bg-soft-coral/20 border-on-soft-coral/35 text-on-soft-coral dark:text-soft-coral'
          }`}
        >
          <span>{resolutionBanner.text}</span>
          <button
            type="button"
            onClick={() => setResolutionBanner(null)}
            aria-label="Dismiss banner"
            className="font-bold text-lg leading-none px-1"
          >
            &times;
          </button>
        </div>
      )}

      {activeSection === 'APPLICATIONS' ? (
        /* Filter Bar & Queue Table Card */
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-lg">
          <div
            role="tablist"
            aria-label="Filter queue by status"
            className="flex flex-wrap items-center gap-gutter-sm"
          >
            {QUEUE_FILTERS.map((f) => {
              const count =
                f.key === 'ALL'
                  ? applications.length
                  : applications.filter((a) => a.status === f.key).length;
              const isActive = activeFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveFilter(f.key)}
                  className={`px-gutter-md py-1.5 rounded-full font-label text-label-sm transition-colors ${
                    isActive
                      ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint'
                      : 'bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-mint-emerald'
                  }`}
                >
                  {f.label} ({count})
                </button>
              );
            })}
          </div>

          {filteredApplications.length === 0 ? (
            <div className="p-12 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-headline-lg opacity-60" aria-hidden="true">
                fact_check
              </span>
              <p className="font-body text-body-md">
                {applications.length === 0
                  ? 'No applications are currently assigned to your account.'
                  : 'No assigned applications match this filter.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline dark:border-dark-outline">
                    <th
                      scope="col"
                      className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      App Reference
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
                      District
                    </th>
                    <th
                      scope="col"
                      className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      Status
                    </th>
                    <th
                      scope="col"
                      className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant text-right"
                    >
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline dark:divide-dark-outline">
                  {filteredApplications.map((app) => {
                    const isFinalized = app.status === 'APPROVED' || app.status === 'REJECTED';
                    return (
                      <tr
                        key={app.id}
                        className="hover:bg-light-surface/70 dark:hover:bg-dark-surface/50 transition-colors"
                      >
                        <td className="py-4 px-gutter-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                          {app.applicationNumber}
                        </td>
                        <td className="py-4 px-gutter-md font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                          {app.applicant?.fullName || 'N/A'}
                        </td>
                        <td className="py-4 px-gutter-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                          {app.property?.surveyNumber || 'N/A'}
                        </td>
                        <td className="py-4 px-gutter-md font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                          {app.property?.district || 'N/A'}
                        </td>
                        <td className="py-4 px-gutter-md">
                          <StatusBadge status={app.status} />
                        </td>
                        <td className="py-4 px-gutter-md text-right whitespace-nowrap">
                          {isFinalized ? (
                            <Link
                              to={`/applications/${app.id}/track`}
                              className="inline-flex items-center px-4 py-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:border-mint-emerald transition-colors"
                            >
                              View Audit
                            </Link>
                          ) : (
                            <Link
                              to={`/officer/applications/${app.id}/review`}
                              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-sm shadow-sm transition-transform duration-state-change hover:-translate-y-0.5"
                            >
                              <span>Review Case</span>
                              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                                arrow_forward
                              </span>
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        /* Parcel Deletion Requests Queue */
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-lg">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Pending Parcel Deletion Requests ({deletionRequests.length})
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Approving deletion permanently removes the property and releases its GIS boundary for future registrations.
              </p>
            </div>
          </header>

          {deletionRequests.length === 0 ? (
            <div className="p-12 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-headline-lg opacity-60" aria-hidden="true">
                verified
              </span>
              <p className="font-body text-body-md">
                No pending parcel deletion requests right now.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              {deletionRequests.map((prop) => {
                const ownerName = prop.owner?.fullName || prop.createdBy?.fullName || 'Unknown';
                const ownerEmail = prop.owner?.email || prop.createdBy?.email || 'N/A';
                const isInspecting = inspectedParcelId === prop.id;
                const isBusy = resolvingId === prop.id;

                return (
                  <article
                    key={prop.id}
                    className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-md"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-gutter-md">
                      <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-warm-sand text-on-warm-sand dark:bg-warm-gold/15 dark:text-warm-gold font-label text-xs font-semibold">
                            Pending Deletion
                          </span>
                          <h3 className="font-mono text-title-md text-light-on-surface dark:text-dark-on-surface font-bold">
                            Survey No. {prop.surveyNumber}
                          </h3>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {prop.area} {prop.areaUnit} • {prop.propertyType}
                          </span>
                        </div>

                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          <strong className="text-light-on-surface dark:text-dark-on-surface">
                            Location:
                          </strong>{' '}
                          {prop.village ? `${prop.village}, ` : ''}
                          {prop.district}, {prop.state} • {prop.address}
                        </p>

                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          <strong className="text-light-on-surface dark:text-dark-on-surface">
                            Owner:
                          </strong>{' '}
                          {ownerName} (<span className="font-mono text-xs">{ownerEmail}</span>)
                          {prop.deletionRequestedAt && (
                            <span>
                              {' '}
                              • Requested{' '}
                              {new Date(prop.deletionRequestedAt).toLocaleString()}
                            </span>
                          )}
                        </p>

                        <div className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-3 mt-1">
                          <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Citizen&apos;s Deletion Reason:
                          </p>
                          <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface mt-0.5">
                            {prop.deletionReason || 'No reason recorded.'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setInspectedParcelId(isInspecting ? null : prop.id)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald transition self-start shrink-0"
                      >
                        <span
                          className="material-symbols-outlined text-body-md text-mint-emerald dark:text-luminous-mint"
                          aria-hidden="true"
                        >
                          satellite_alt
                        </span>
                        <span>
                          {isInspecting
                            ? 'Hide Satellite Map'
                            : 'Inspect on Satellite Map'}
                        </span>
                      </button>
                    </div>

                    {isInspecting && (
                      <div className="pt-1">
                        <PropertyMap properties={[prop]} height="280px" zoom={17} />
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline dark:border-dark-outline">
                      <div className="flex-1 flex flex-col gap-1">
                        <label
                          htmlFor={`remarks-${prop.id}`}
                          className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        >
                          Officer Remarks (Optional)
                        </label>
                        <input
                          id={`remarks-${prop.id}`}
                          type="text"
                          value={remarksById[prop.id] || ''}
                          onChange={(e) =>
                            setRemarksById((prev) => ({
                              ...prev,
                              [prop.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional audit note sent to citizen..."
                          className="w-full px-3 py-2 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleResolveDeletion(prop, 'REJECT')}
                          className="px-4 py-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald disabled:opacity-50 transition"
                        >
                          {isBusy ? 'Processing...' : 'Reject Request'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleResolveDeletion(prop, 'APPROVE')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#EF4444] text-white font-label text-label-sm shadow-sm hover:opacity-95 disabled:opacity-50 transition"
                        >
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                            delete_forever
                          </span>
                          <span>
                            {isBusy ? 'Deleting...' : 'Approve & Delete Parcel'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
