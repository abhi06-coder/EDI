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

  const approvedCount = applications.filter((a) => a.status === 'APPROVED').length;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Top Greeting Banner Card */}
      <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg md:p-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Welcome back, {user?.fullName}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Monitor your registered land parcels, GIS coordinates, and active verification requests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <Link
            to="/properties/add"
            className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>Add Property</span>
          </Link>

          <Link
            to="/applications"
            className="inline-flex items-center justify-center px-gutter-md py-2.5 rounded-full bg-forest-slate dark:bg-dark-surface text-on-forest-slate dark:text-dark-on-surface border border-forest-slate dark:border-dark-outline-variant font-label text-label-lg transition-transform duration-state-change hover:-translate-y-0.5"
          >
            Verification Requests
          </Link>
        </div>
      </section>

      {/* 3 KPI Bento Stat Cards */}
      <section aria-label="Property summary metrics" className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
        <article className="h-full rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              My Properties
            </span>
            <span className="font-display text-display-xl-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {properties.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total recorded
            </span>
          </div>
          <div className="w-12 h-12 rounded-full bg-soft-sage dark:bg-dark-surface text-deep-emerald dark:text-luminous-mint flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              home_work
            </span>
          </div>
        </article>

        <article className="h-full rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Applications
            </span>
            <span className="font-display text-display-xl-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {applications.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Submitted
            </span>
          </div>
          <div className="w-12 h-12 rounded-full bg-soft-sky dark:bg-dark-surface text-on-soft-sky dark:text-soft-sky flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              description
            </span>
          </div>
        </article>

        <article className="h-full rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Approved
            </span>
            <span className="font-display text-display-xl-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {approvedCount}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Verified
            </span>
          </div>
          <div className="w-12 h-12 rounded-full bg-warm-sand dark:bg-warm-gold/15 text-on-warm-sand dark:text-warm-gold flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              verified
            </span>
          </div>
        </article>
      </section>

      {/* Bottom Asymmetric 2-Column Grid (52% Left / 48% Right) */}
      <section className="grid grid-cols-1 lg:grid-cols-[52fr_48fr] gap-gutter-lg items-stretch">
        {/* Left Card: Live GIS Property Map */}
        <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-title-lg text-mint-emerald dark:text-luminous-mint" aria-hidden="true">
                map
              </span>
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                GIS Property Map
              </h2>
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Satellite • WGS84
            </span>
          </header>

          {properties.length > 0 ? (
            <PropertyMap properties={properties} height="320px" />
          ) : (
            <div className="h-[320px] flex flex-col items-center justify-center gap-2 bg-light-surface dark:bg-dark-surface rounded-md border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant text-sm px-4 text-center">
              <span className="material-symbols-outlined text-headline-lg text-mint-emerald dark:text-luminous-mint" aria-hidden="true">
                add_location_alt
              </span>
              <p>No properties mapped yet.</p>
              <Link
                to="/properties/add"
                className="font-label text-label-lg text-deep-emerald dark:text-luminous-mint hover:underline"
              >
                Register a new property with GPS coordinates
              </Link>
            </div>
          )}
        </article>

        {/* Right Card: Recent Applications */}
        <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Recent Applications
              </h2>
              <Link
                to="/applications"
                className="inline-flex items-center gap-1 font-label text-label-lg text-deep-emerald dark:text-luminous-mint hover:underline"
              >
                <span>View All</span>
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </header>

            {applications.length > 0 ? (
              <div className="flex flex-col gap-gutter-md">
                {applications.map((app) => (
                  <div
                    key={app.id}
                    className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md transition-colors duration-state-change hover:border-mint-emerald/50"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                          {app.applicationNumber}
                        </span>
                        <StatusBadge status={app.status} />
                      </div>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        Survey: {app.property?.surveyNumber || 'N/A'} •{' '}
                        {new Date(app.submittedAt).toLocaleDateString()}
                      </p>
                    </div>

                    <Link
                      to={`/applications/${app.id}/track`}
                      className="inline-flex items-center justify-center gap-1 px-gutter-md py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald dark:hover:border-luminous-mint transition-colors shrink-0"
                    >
                      <span>Track</span>
                      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                        arrow_forward
                      </span>
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant text-sm">
                <span className="material-symbols-outlined text-headline-lg opacity-60" aria-hidden="true">
                  assignment
                </span>
                <p>No verification applications yet.</p>
              </div>
            )}
          </div>

          <div className="pt-gutter-sm border-t border-light-outline dark:border-dark-outline flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="font-body text-body-sm">
              All submissions logged to immutable audit trail
            </span>
            <span className="material-symbols-outlined text-body-md text-mint-emerald dark:text-luminous-mint" aria-hidden="true">
              verified_user
            </span>
          </div>
        </article>
      </section>
    </div>
  );
};
