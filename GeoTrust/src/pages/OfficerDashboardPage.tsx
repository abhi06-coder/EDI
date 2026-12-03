import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { applicationService } from '../services/applicationService';
import { Application } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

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
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('ALL');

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

  if (loading) return <LoadingSpinner message="Loading assigned applications..." />;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header */}
      <header className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          Verification Review Queue
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Inspect assigned land parcels, documents, and GIS coordinates
        </p>
      </header>

      {/* 3 KPI Stat Cards */}
      <section aria-label="Officer queue metrics" className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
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
      </section>

      {/* Filter Bar & Queue Table Card */}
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
    </div>
  );
};
