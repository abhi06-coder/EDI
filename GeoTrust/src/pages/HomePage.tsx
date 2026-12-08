import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { publicService } from '../services/publicService';
import { PublicGovernanceStats } from '../types';

const WORKFLOW_STEPS = [
  {
    id: 0,
    label: 'Submitted',
    icon: 'upload_file',
    chipText: '⏳ SUBMITTED • GT-2026-0001',
    note: 'Parcel metadata & deeds uploaded to encrypted vault.',
  },
  {
    id: 1,
    label: 'Officer Audit',
    icon: 'fact_check',
    chipText: '🔎 UNDER REVIEW • GT-2026-0001',
    note: 'Assigned officer inspects GIS coordinates & documents.',
  },
  {
    id: 2,
    label: 'Verified',
    icon: 'verified',
    chipText: '✓ APPROVED • GT-2026-0001',
    note: 'Immutable decision recorded in status audit history.',
  },
];

const FALLBACK_STATS: PublicGovernanceStats = {
  totalParcels: 12,
  verifiedParcels: 8,
  totalAreaSqm: 84250,
  bandhkamPermits: 6,
  sanctionedPermits: 3,
  activeAcquisitions: 2,
  ledgerBlocks: 24,
};

export const HomePage: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const [activeStep, setActiveStep] = useState(2);
  const [stats, setStats] = useState<PublicGovernanceStats>(FALLBACK_STATS);
  const [statsLive, setStatsLive] = useState(false);

  useEffect(() => {
    let active = true;
    publicService
      .getStats()
      .then((res) => {
        if (active && res.success && res.data) {
          setStats(res.data);
          setStatsLive(true);
        }
      })
      .catch(() => {
        // Retain fallback governance figures silently if API is waking up
      });
    return () => {
      active = false;
    };
  }, []);

  const dashboardPath =
    user?.role === 'VERIFICATION_OFFICER'
      ? '/officer'
      : user?.role === 'ADMIN'
      ? '/admin'
      : '/dashboard';

  const currentStep = WORKFLOW_STEPS[activeStep];

  return (
    <div className="flex flex-col justify-between">
      {/* Asymmetric Split Hero (48% Left / 52% Right) */}
      <section
        id="gis-map"
        className="max-w-7xl mx-auto w-full px-gutter-md md:px-page-margin pt-gutter-xl pb-gutter-lg md:pt-12 md:pb-10"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[48fr_52fr] gap-gutter-xl lg:gap-12 items-center">
          {/* Left Side */}
          <div className="flex flex-col items-start gap-gutter-lg">
            <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full bg-soft-sage dark:bg-dark-surface-container text-on-soft-sage dark:text-luminous-mint border border-mint-emerald/30 font-label text-label-sm uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-mint-emerald dark:bg-luminous-mint" aria-hidden="true" />
              <span>GIS LAND GOVERNANCE</span>
            </span>

            <h1 className="font-display text-display-xl-mobile md:text-display-xl text-light-on-surface dark:text-dark-on-surface text-balance">
              Land Records, Verified Spatially.
            </h1>

            <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty max-w-lg">
              Digital parcel mapping, secure deed uploads, and transparent officer approvals backed by complete audit trails.
            </p>

            {/* Hero Pill Buttons */}
            <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
              {isAuthenticated ? (
                <Link
                  to={dashboardPath}
                  className="inline-flex items-center justify-center gap-2 px-gutter-lg py-3.5 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-label-lg shadow-sm transition-transform duration-state-change ease-state-change hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-emerald"
                >
                  <span>Go to Dashboard</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="inline-flex items-center justify-center px-gutter-lg py-3.5 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-label-lg shadow-sm transition-transform duration-state-change ease-state-change hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-emerald"
                  >
                    Create Citizen Account
                  </Link>

                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center px-gutter-lg py-3.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg transition-transform duration-state-change ease-state-change hover:-translate-y-0.5 hover:border-mint-emerald dark:hover:border-luminous-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-emerald"
                  >
                    Sign In (All Roles)
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Right Side: Interactive Spatial Widget Collage */}
          <div id="verification" className="relative py-gutter-lg md:py-gutter-xl md:px-gutter-lg">
            {/* Decorative Geometric Accents */}
            <div
              className="hidden sm:block absolute -top-2 right-2 w-40 h-40 rounded-full bg-warm-sand dark:bg-warm-gold/10 pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="hidden sm:block absolute bottom-2 left-0 w-28 h-28 rounded-full bg-soft-sage dark:bg-luminous-mint/10 pointer-events-none"
              aria-hidden="true"
            />

            {/* Main Map Card */}
            <div className="relative z-10 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_20px_50px_-12px_rgba(15,41,46,0.12)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] overflow-hidden p-gutter-md">
              <div className="relative rounded-md overflow-hidden bg-soft-sage/60 dark:bg-dark-surface border border-light-outline dark:border-dark-outline h-[300px] sm:h-[330px]">
                <svg
                  className="w-full h-full"
                  viewBox="0 0 560 340"
                  fill="none"
                  preserveAspectRatio="xMidYMid slice"
                  aria-label="Interactive vector map of Pune Survey 125/2"
                >
                  <g className="stroke-light-outline-variant/50 dark:stroke-dark-outline-variant/40" strokeWidth="1">
                    <line x1="0" y1="68" x2="560" y2="68" />
                    <line x1="0" y1="136" x2="560" y2="136" />
                    <line x1="0" y1="204" x2="560" y2="204" />
                    <line x1="0" y1="272" x2="560" y2="272" />
                    <line x1="112" y1="0" x2="112" y2="340" />
                    <line x1="224" y1="0" x2="224" y2="340" />
                    <line x1="336" y1="0" x2="336" y2="340" />
                    <line x1="448" y1="0" x2="448" y2="340" />
                  </g>

                  <path
                    d="M-20 265 C 90 240, 170 285, 290 235 C 390 195, 470 220, 580 185"
                    className="stroke-mint-emerald/25 dark:stroke-luminous-mint/20"
                    strokeWidth="18"
                    strokeLinecap="round"
                  />
                  <path
                    d="M40 35 L 520 305"
                    className="stroke-light-outline-variant dark:stroke-dark-outline-variant"
                    strokeWidth="2.5"
                    strokeDasharray="6 6"
                  />
                  <path
                    d="M165 0 L 210 340"
                    className="stroke-light-outline-variant dark:stroke-dark-outline-variant"
                    strokeWidth="2"
                  />
                  <path
                    d="M380 0 L 340 340"
                    className="stroke-light-outline-variant dark:stroke-dark-outline-variant"
                    strokeWidth="2"
                  />

                  <polygon
                    points="120,85 215,75 225,155 135,165"
                    className="fill-light-surface-container/60 dark:fill-dark-surface-container/60 stroke-light-outline-variant dark:stroke-dark-outline-variant"
                    strokeWidth="1.5"
                  />
                  <polygon
                    points="340,185 450,170 465,260 355,270"
                    className="fill-light-surface-container/60 dark:fill-dark-surface-container/60 stroke-light-outline-variant dark:stroke-dark-outline-variant"
                    strokeWidth="1.5"
                  />

                  <polygon
                    points="228,96 346,82 372,172 246,192"
                    className="fill-mint-emerald/25 dark:fill-luminous-mint/25 stroke-mint-emerald dark:stroke-luminous-mint transition-colors duration-state-change"
                    strokeWidth="2.8"
                    strokeLinejoin="round"
                  />

                  <circle cx="228" cy="96" r="4" className="fill-light-surface-container dark:fill-dark-surface-container stroke-mint-emerald dark:stroke-luminous-mint" strokeWidth="2" />
                  <circle cx="346" cy="82" r="4" className="fill-light-surface-container dark:fill-dark-surface-container stroke-mint-emerald dark:stroke-luminous-mint" strokeWidth="2" />
                  <circle cx="372" cy="172" r="4" className="fill-light-surface-container dark:fill-dark-surface-container stroke-mint-emerald dark:stroke-luminous-mint" strokeWidth="2" />
                  <circle cx="246" cy="192" r="4" className="fill-light-surface-container dark:fill-dark-surface-container stroke-mint-emerald dark:stroke-luminous-mint" strokeWidth="2" />
                </svg>

                {/* Glowing Pulsing Pin */}
                <div className="absolute top-[39%] left-[52%] -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                  <span className="absolute w-10 h-10 rounded-full bg-mint-emerald/30 dark:bg-luminous-mint/30 animate-ping" />
                  <span className="relative w-5 h-5 rounded-full bg-mint-emerald dark:bg-luminous-mint border-2 border-light-surface-container dark:border-dark-surface-container shadow-md" />
                </div>

                {/* Coordinate Pill inside Map */}
                <div className="absolute bottom-3 left-3 inline-flex items-center gap-gutter-xs px-3 py-1.5 rounded-full bg-forest-slate/90 dark:bg-dark-surface/90 text-on-forest-slate border border-on-forest-slate/15 shadow-sm">
                  <span className="material-symbols-outlined text-body-sm text-luminous-mint" aria-hidden="true">
                    location_on
                  </span>
                  <span className="font-mono text-mono-sm tabular-nums">
                    Survey 125/2 • 18.52°N, 73.85°E
                  </span>
                </div>
              </div>
            </div>

            {/* Floating Top-Left Pill Card */}
            <div className="relative sm:absolute sm:top-0 sm:left-0 z-20 mt-gutter-md sm:mt-0 inline-flex items-center gap-2.5 px-gutter-md py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_12px_28px_-6px_rgba(15,41,46,0.16)] dark:shadow-[0_12px_28px_-6px_rgba(0,0,0,0.5)]">
              <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-mint-emerald opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-mint-emerald dark:bg-luminous-mint" />
              </span>
              <span className="font-mono text-mono-sm text-deep-emerald dark:text-luminous-mint tabular-nums">
                {currentStep.chipText}
              </span>
            </div>

            {/* Floating Bottom-Right Interactive 3-Step Visual Progress */}
            <div
              id="audit-trail"
              className="relative sm:absolute sm:bottom-0 sm:right-0 z-20 mt-gutter-md sm:mt-0 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_16px_36px_-8px_rgba(15,41,46,0.18)] dark:shadow-[0_16px_36px_-8px_rgba(0,0,0,0.55)] px-gutter-md py-3"
            >
              <div className="flex flex-wrap items-center gap-gutter-sm">
                {WORKFLOW_STEPS.map((step, idx) => {
                  const isActive = idx === activeStep;
                  const isCompleted = idx <= activeStep;
                  return (
                    <React.Fragment key={step.id}>
                      <button
                        type="button"
                        onClick={() => setActiveStep(idx)}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                          isActive
                            ? 'bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald shadow-sm'
                            : isCompleted
                            ? 'bg-soft-sage dark:bg-dark-outline text-deep-emerald dark:text-luminous-mint'
                            : 'bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          {step.icon}
                        </span>
                        <span>{step.label}</span>
                      </button>
                      {idx < WORKFLOW_STEPS.length - 1 && (
                        <span
                          className={`hidden sm:inline-block w-4 h-0.5 rounded-full ${
                            idx < activeStep
                              ? 'bg-mint-emerald dark:bg-luminous-mint'
                              : 'bg-light-outline-variant dark:bg-dark-outline-variant'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
              <p className="mt-2 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {currentStep.note}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Bento Capabilities Strip (45% / 27.5% / 27.5%) */}
      <section className="max-w-7xl mx-auto w-full px-gutter-md md:px-page-margin py-gutter-lg">
        <div className="grid grid-cols-1 lg:grid-cols-[45fr_27.5fr_27.5fr] gap-gutter-lg items-stretch">
          <article className="relative overflow-hidden h-full flex flex-col justify-between gap-gutter-lg p-gutter-lg rounded-xl bg-forest-slate text-on-forest-slate border border-forest-slate shadow-[0_12px_30px_-10px_rgba(15,41,46,0.28)] transition-transform duration-state-change ease-state-change hover:-translate-y-1">
            <svg
              className="absolute -right-6 -bottom-6 w-56 h-40 opacity-15 pointer-events-none"
              viewBox="0 0 240 160"
              fill="none"
              aria-hidden="true"
            >
              <path d="M10 140 C 50 90, 110 130, 160 75 C 190 40, 220 55, 240 25" stroke="#34D399" strokeWidth="1.5" />
              <path d="M10 115 C 60 65, 115 105, 165 50 C 195 20, 220 35, 240 10" stroke="#34D399" strokeWidth="1.2" />
              <path d="M25 155 C 75 110, 125 145, 175 95 C 205 65, 225 75, 240 50" stroke="#FFFFFF" strokeWidth="1" />
            </svg>

            <div className="relative z-10 w-11 h-11 rounded-full bg-mint-emerald/20 text-luminous-mint flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                location_on
              </span>
            </div>
            <header className="relative z-10 flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-title-lg text-on-forest-slate">
                Interactive GIS Mapping
              </h2>
              <p className="font-body text-body-md text-on-forest-slate/80">
                Plot land parcels with OpenStreetMap &amp; Leaflet using live latitude and longitude coordinates.
              </p>
            </header>
          </article>

          <article className="h-full flex flex-col justify-between gap-gutter-lg p-gutter-lg rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none transition-transform duration-state-change ease-state-change hover:-translate-y-1">
            <div className="w-11 h-11 rounded-full bg-soft-sage dark:bg-dark-outline text-deep-emerald dark:text-luminous-mint flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                verified_user
              </span>
            </div>
            <header className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-title-lg text-light-on-surface-container dark:text-dark-on-surface-container">
                Document Vault
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Secure PDF, JPG &amp; PNG deed uploads up to 10MB stored directly in PostgreSQL with strict RBAC.
              </p>
            </header>
          </article>

          <article className="h-full flex flex-col justify-between gap-gutter-lg p-gutter-lg rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none transition-transform duration-state-change ease-state-change hover:-translate-y-1">
            <div className="w-11 h-11 rounded-full bg-warm-sand dark:bg-warm-gold/15 text-on-warm-sand dark:text-warm-gold flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                timeline
              </span>
            </div>
            <header className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-title-lg text-light-on-surface-container dark:text-dark-on-surface-container">
                Verified Lifecycle
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Multi-stage officer review audit trail from SUBMITTED to APPROVED or REJECTED.
              </p>
            </header>
          </article>
        </div>
      </section>

      {/* Live State Land Governance Metrics */}
      <section className="max-w-7xl mx-auto w-full px-gutter-md md:px-page-margin py-gutter-lg">
        <div className="rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg md:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-2 font-label text-label-sm uppercase tracking-wider text-deep-emerald dark:text-luminous-mint">
                <span
                  className={`w-2 h-2 rounded-full ${
                    statsLive ? 'bg-mint-emerald animate-pulse' : 'bg-warm-gold'
                  }`}
                  aria-hidden="true"
                />
                <span>{statsLive ? 'Live Registry Telemetry' : 'Platform Overview'}</span>
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-1">
                Live State Land Governance Metrics
              </h2>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Aggregate spatial, Bandhkam Parwanagi, acquisition &amp; blockchain ledger counts across GeoTrust.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-4 flex flex-col gap-1">
              <span className="font-label text-xs uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Total Land Parcels Mapped
              </span>
              <strong className="font-mono text-2xl font-bold text-deep-emerald dark:text-luminous-mint tabular-nums">
                {stats.totalParcels.toLocaleString('en-IN')}
              </strong>
              <span className="font-body text-xs text-light-on-surface-variant">
                Active GeoJSON WGS84 polygon claims
              </span>
            </div>

            <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-4 flex flex-col gap-1">
              <span className="font-label text-xs uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Verified &amp; ULPIN-Minted Plots
              </span>
              <strong className="font-mono text-2xl font-bold text-deep-emerald dark:text-luminous-mint tabular-nums">
                {stats.verifiedParcels.toLocaleString('en-IN')}
              </strong>
              <span className="font-body text-xs text-light-on-surface-variant">
                14-digit Bhu-Aadhaar spatial IDs issued
              </span>
            </div>

            <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-4 flex flex-col gap-1">
              <span className="font-label text-xs uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Total Surveyed Area
              </span>
              <strong className="font-mono text-xl font-bold text-deep-emerald dark:text-luminous-mint tabular-nums">
                {Math.round(stats.totalAreaSqm).toLocaleString('en-IN')} sq.m
              </strong>
              <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
                {(stats.totalAreaSqm / 4046.8564224).toFixed(2)} Acres mapped
              </span>
            </div>

            <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-4 flex flex-col gap-1">
              <span className="font-label text-xs uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Bandhkam Building Sanctions Issued
              </span>
              <strong className="font-mono text-2xl font-bold text-deep-emerald dark:text-luminous-mint tabular-nums">
                {stats.sanctionedPermits.toLocaleString('en-IN')}{' '}
                <span className="text-sm font-normal text-light-on-surface-variant">
                  / {stats.bandhkamPermits} applications
                </span>
              </strong>
              <span className="font-body text-xs text-light-on-surface-variant">
                CC, Plinth &amp; Occupancy Certificates under UDCPR
              </span>
            </div>

            <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-4 flex flex-col gap-1">
              <span className="font-label text-xs uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Govt Acquisition Corridors Tracked
              </span>
              <strong className="font-mono text-2xl font-bold text-deep-emerald dark:text-luminous-mint tabular-nums">
                {stats.activeAcquisitions.toLocaleString('en-IN')}
              </strong>
              <span className="font-body text-xs text-light-on-surface-variant">
                RFCTLARR 2013 spatial compensation overlays
              </span>
            </div>

            <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-4 flex flex-col gap-1">
              <span className="font-label text-xs uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Tamper-Proof Blockchain Blocks
              </span>
              <strong className="font-mono text-2xl font-bold text-deep-emerald dark:text-luminous-mint tabular-nums">
                {stats.ledgerBlocks.toLocaleString('en-IN')}
              </strong>
              <span className="font-body text-xs text-light-on-surface-variant">
                Sequential SHA-256 hash-chain audit events
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Authoritative Governance Pillars */}
      <section className="max-w-7xl mx-auto w-full px-gutter-md md:px-page-margin py-gutter-md">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-5 flex flex-col gap-2">
            <span className="material-symbols-outlined text-title-lg text-deep-emerald dark:text-luminous-mint" aria-hidden="true">
              badge
            </span>
            <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Digital 7/12 &amp; Bhu-Aadhaar Registry
            </h3>
            <p className="font-body text-xs text-light-on-surface-variant leading-relaxed">
              Every verified plot receives a deterministic 14-digit ULPIN minted from its WGS84 polygon centroid along with Khata, Class, and Chaturseem boundary records.
            </p>
          </article>

          <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-5 flex flex-col gap-2">
            <span className="material-symbols-outlined text-title-lg text-deep-emerald dark:text-luminous-mint" aria-hidden="true">
              apartment
            </span>
            <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              UDCPR Bandhkam Parwanagi
            </h3>
            <p className="font-body text-xs text-light-on-surface-variant leading-relaxed">
              Automated FSI, ground coverage, setback, and development fee scrutiny progressing cleanly from Commencement Certificate through Plinth Verification to QR Occupancy Certificate.
            </p>
          </article>

          <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-5 flex flex-col gap-2">
            <span className="material-symbols-outlined text-title-lg text-deep-emerald dark:text-luminous-mint" aria-hidden="true">
              account_balance
            </span>
            <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              RFCTLARR 2013 Land Acquisition
            </h3>
            <p className="font-body text-xs text-light-on-surface-variant leading-relaxed">
              Polygon &amp; corridor spatial intersection computes affected sq.m, statutory 100% solatium &amp; multipliers, officer ground verification, and landowner award tracking.
            </p>
          </article>

          <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-5 flex flex-col gap-2">
            <span className="material-symbols-outlined text-title-lg text-deep-emerald dark:text-luminous-mint" aria-hidden="true">
              link
            </span>
            <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              SHA-256 Tamper-Evident Audit Ledger
            </h3>
            <p className="font-body text-xs text-light-on-surface-variant leading-relaxed">
              All deeds, encumbrance locks, sanctions, and acquisition awards anchor into an immutable SHA-256 permissioned hash-chain verifiable end-to-end.
            </p>
          </article>
        </div>
      </section>

      {/* Compliance Disclaimer Banner */}
      <section className="max-w-7xl mx-auto w-full px-gutter-md md:px-page-margin pt-gutter-sm">
        <div className="rounded-xl bg-warm-sand/60 dark:bg-warm-gold/10 border border-warm-gold/40 p-gutter-md md:px-gutter-lg flex items-start gap-gutter-sm">
          <span className="material-symbols-outlined text-title-lg text-on-warm-sand dark:text-warm-gold shrink-0 mt-0.5" aria-hidden="true">
            info
          </span>
          <p className="font-body text-body-sm text-on-warm-sand dark:text-warm-gold">
            <strong className="font-label font-semibold">Compliance Notice:</strong> GeoTrust is a technical workflow platform for property verification workflows and record management. It does not establish legal ownership or issue statutory land titles.
          </p>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="w-full max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg pb-gutter-lg">
        <div className="border-t border-light-outline dark:border-dark-outline pt-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-gutter-sm text-center sm:text-left">
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            © 2026 GeoTrust
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Technical workflow platform • Does not establish legal ownership or replace statutory land titles
          </p>
        </div>
      </footer>
    </div>
  );
};
