import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type L from 'leaflet';
import { publicService } from '../services/publicService';
import { Property, PublicParcelSearchResult } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { PropertyMap } from '../components/map/PropertyMap';
import { BulkPlotImportModal } from '../components/admin/BulkPlotImportModal';

function parseChaturseem(
  raw: unknown
): { north?: string; south?: string; east?: string; west?: string } | null {
  if (!raw) return null;
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const rec = obj as Record<string, unknown>;
  const normalized = {
    north: typeof rec.north === 'string' ? rec.north.trim() : undefined,
    south: typeof rec.south === 'string' ? rec.south.trim() : undefined,
    east: typeof rec.east === 'string' ? rec.east.trim() : undefined,
    west: typeof rec.west === 'string' ? rec.west.trim() : undefined,
  };
  if (
    !normalized.north &&
    !normalized.south &&
    !normalized.east &&
    !normalized.west
  ) {
    return null;
  }
  return normalized;
}

export const PublicPortalPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery =
    searchParams.get('q') || searchParams.get('survey') || '';

  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<PublicParcelSearchResult[]>([]);
  const [selected, setSelected] = useState<PublicParcelSearchResult | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<'ALL' | 'FOCUS'>('ALL');
  const [fitAllTrigger, setFitAllTrigger] = useState(1);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [showImportModal, setShowImportModal] = useState(false);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const runSearch = async (searchText: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await publicService.searchParcels(searchText);
      if (res.success && Array.isArray(res.data)) {
        setResults(res.data);
        setSelected(res.data[0] || null);
        setMapMode('ALL');
        setFitAllTrigger((n) => n + 1);
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to search registry.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSearch(initialQuery);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchParams(query.trim() ? { q: query.trim() } : {});
    runSearch(query.trim());
  };

  const resultById = useMemo(() => {
    const map = new Map<string, PublicParcelSearchResult>();
    for (const r of results) map.set(r.id, r);
    return map;
  }, [results]);

  const allAsProperties: Property[] = useMemo(
    () =>
      results.map((item) => ({
        id: item.id,
        createdById: 'registry',
        surveyNumber: item.surveyNumber,
        propertyType: item.propertyType,
        area: item.area,
        areaUnit: item.areaUnit,
        address: [item.village, item.district, item.state]
          .filter(Boolean)
          .join(', '),
        village: item.village,
        taluka: item.taluka,
        district: item.district,
        state: item.state,
        latitude: item.centroid?.lat ?? item.latitude,
        longitude: item.centroid?.lng ?? item.longitude,
        boundary: item.boundary,
        encumbranceStatus: item.encumbranceStatus,
        createdAt: '',
        updatedAt: '',
      })),
    [results]
  );

  const getUniversalPolygonStyle = (
    prop: Property,
    isSelected: boolean
  ): L.PathOptions => {
    const rec = resultById.get(prop.id);
    const enc = (rec?.encumbranceStatus || prop.encumbranceStatus || 'CLEAR').toUpperCase();
    const verif = (rec?.verificationStatus || 'UNVERIFIED').toUpperCase();

    let fillColor = '#f59e0b'; // Amber default (mortgage / submitted / under_review)
    if (
      enc === 'GOVT_ACQUISITION_FREEZE' ||
      enc === 'COURT_STAY' ||
      verif === 'REJECTED'
    ) {
      fillColor = '#ef4444'; // Rose Red
    } else if (verif === 'APPROVED' && enc === 'CLEAR') {
      fillColor = '#10b981'; // Emerald Green
    } else if (
      enc === 'BANK_MORTGAGE' ||
      verif === 'SUBMITTED' ||
      verif === 'UNDER_REVIEW' ||
      verif === 'ADDITIONAL_INFO_REQUIRED' ||
      verif === 'RESUBMITTED'
    ) {
      fillColor = '#f59e0b'; // Amber
    }

    if (isSelected) {
      return {
        color: '#22d3ee',
        fillColor,
        fillOpacity: 0.45,
        weight: 4,
      };
    }

    return {
      color: fillColor,
      fillColor,
      fillOpacity: 0.28,
      weight: 2.5,
    };
  };

  const handleSelectParcelFromMap = (prop: Property) => {
    const found = resultById.get(prop.id);
    if (!found) return;
    setSelected(found);
    itemRefs.current[found.id]?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  };

  const selectedChaturseem = selected ? parseChaturseem(selected.chaturseem) : null;
  const selectedEncumbranceStatus = selected?.encumbranceStatus || 'CLEAR';
  const sanctionedPermits = Array.isArray(selected?.sanctionedBuildingPermits)
    ? selected!.sanctionedBuildingPermits
    : [];

  return (
    <div className="max-w-7xl mx-auto w-full px-gutter-md md:px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
      {/* Header + Search Bar */}
      <section className="rounded-2xl bg-forest-slate text-on-forest-slate p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex w-fit items-center gap-2 px-3 py-1 rounded-full bg-mint-emerald/20 border border-luminous-mint/40 font-label text-xs text-luminous-mint">
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              public
            </span>
            <span>Admin Universal Land &amp; ULPIN Registry Explorer</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-mint-emerald text-on-mint-emerald font-label text-xs font-semibold shadow-sm hover:opacity-95"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                upload_file
              </span>
              <span>Bulk Import Plots (CSV / GeoJSON)</span>
            </button>
            <Link
              to="/ledger"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 font-label text-xs text-white"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                link
              </span>
              <span>Blockchain Ledger Explorer</span>
            </Link>
          </div>
        </div>

        <h1 className="font-display text-headline-lg text-white">
          Verify Land Title, Encumbrances &amp; Building Sanctions
        </h1>
        <p className="font-body text-body-md text-white/80 max-w-2xl">
          Search any registered parcel by 14-digit ULPIN, Survey / Gat Number, Village, or District to inspect its GIS boundary, Mortgage/Court/Acquisition locks, and sanctioned Commencement / Occupancy Certificates.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter 14-digit ULPIN, Survey No. (e.g. 142/A-1), or Village..."
            className="flex-1 px-5 py-3 rounded-full bg-white text-[#0F292E] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-luminous-mint"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3 rounded-full bg-mint-emerald text-on-mint-emerald font-label text-label-lg font-semibold hover:opacity-95 disabled:opacity-50"
          >
            {loading ? 'Searching...' : 'Verify Title'}
          </button>
        </form>
      </section>

      {error && (
        <div className="rounded-xl bg-soft-coral border border-on-soft-coral/35 p-4 text-on-soft-coral text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingSpinner message="Querying universal ULPIN registry..." />
      ) : results.length === 0 ? (
        <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-12 text-center text-light-on-surface-variant">
          No parcels matched your search query.
        </div>
      ) : (
        <>
          {/* Universal All-Parcels Satellite Map Explorer */}
          <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface mr-1">
                  Universal Parcel Map ({results.length})
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-soft-sage/60 dark:bg-luminous-mint/10 text-on-soft-sage dark:text-luminous-mint font-label text-[11px]">
                  <span className="w-2 h-2 rounded-full bg-[#10b981]" />
                  Approved &amp; Clear
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-warm-sand/60 dark:bg-warm-gold/10 text-on-warm-sand dark:text-warm-gold font-label text-[11px]">
                  <span className="w-2 h-2 rounded-full bg-[#f59e0b]" />
                  Mortgage / Pending / Review
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-soft-coral/60 dark:bg-soft-coral/15 text-on-soft-coral dark:text-soft-coral font-label text-[11px]">
                  <span className="w-2 h-2 rounded-full bg-[#ef4444]" />
                  Stay / Govt Freeze
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-400/40 font-label text-[11px]">
                  <span className="w-2 h-2 rounded-full bg-[#22d3ee]" />
                  Selected Plot
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5 bg-light-surface dark:bg-dark-surface p-1 rounded-full border border-light-outline dark:border-dark-outline">
                <button
                  type="button"
                  onClick={() => {
                    setMapMode('ALL');
                    setFitAllTrigger((n) => n + 1);
                  }}
                  className={`px-3 py-1 rounded-full font-label text-xs transition ${
                    mapMode === 'ALL'
                      ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-semibold'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Show All Universal Plots (Fit All)
                </button>
                <button
                  type="button"
                  disabled={!selected}
                  onClick={() => {
                    setMapMode('FOCUS');
                    setFocusTrigger((n) => n + 1);
                  }}
                  className={`px-3 py-1 rounded-full font-label text-xs transition disabled:opacity-45 ${
                    mapMode === 'FOCUS'
                      ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-semibold'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Focus Selected Plot
                </button>
              </div>
            </div>

            <PropertyMap
              properties={allAsProperties}
              height="380px"
              zoom={11}
              selectedPropertyId={selected?.id ?? null}
              fitAllTrigger={fitAllTrigger}
              focusSelectedTrigger={focusTrigger}
              getPolygonStyle={getUniversalPolygonStyle}
              showCornerVertices={false}
              showPinsForAll={false}
              onMarkerClick={handleSelectParcelFromMap}
            />
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-gutter-lg items-start">
            {/* Result List */}
            <div className="flex flex-col gap-2 max-h-[640px] overflow-y-auto pr-1">
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface px-1 sticky top-0 bg-light-surface dark:bg-dark-surface py-1 z-10">
                Registry Parcels ({results.length})
              </h2>
              {results.map((item) => {
                const active = selected?.id === item.id;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      itemRefs.current[item.id] = el;
                    }}
                    type="button"
                    onClick={() => {
                      setSelected(item);
                      setMapMode('FOCUS');
                      setFocusTrigger((n) => n + 1);
                    }}
                    className={`text-left rounded-xl p-4 border transition ${
                      active
                        ? 'bg-soft-sage/50 dark:bg-luminous-mint/10 border-mint-emerald shadow-sm ring-1 ring-mint-emerald/40'
                        : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline dark:border-dark-outline hover:border-mint-emerald/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-title-md font-bold">
                        Survey {item.surveyNumber}
                      </span>
                      <StatusBadge status={item.encumbranceStatus || 'CLEAR'} />
                    </div>
                    <p className="font-mono text-xs text-deep-emerald dark:text-luminous-mint mt-1">
                      ULPIN: {item.ulpin || 'Pending Mint'}
                    </p>
                    <p className="font-body text-xs text-light-on-surface-variant mt-0.5">
                      {[item.village, item.district, item.state]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] font-mono text-light-on-surface-variant">
                      <span>{item.owner?.fullName || 'Verified Landowner'}</span>
                      <span>{item.verificationStatus}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Detailed Inspection Card */}
            {selected && (
              <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
                <header className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-light-outline dark:border-dark-outline">
                  <div>
                    <span className="font-mono text-xs text-deep-emerald dark:text-luminous-mint font-semibold">
                      Bhu-Aadhaar (ULPIN): {selected.ulpin || 'Pending'}
                    </span>
                    <h2 className="font-headline text-headline-lg mt-0.5">
                      Survey {selected.surveyNumber} • {selected.propertyType}
                    </h2>
                    <p className="text-xs text-light-on-surface-variant">
                      {[
                        selected.village,
                        selected.taluka,
                        selected.district,
                        selected.state,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      {selected.owner?.fullName
                        ? ` • Owner: ${selected.owner.fullName}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={selected.verificationStatus || 'UNVERIFIED'} />
                    <StatusBadge status={selectedEncumbranceStatus} />
                  </div>
                </header>

                {/* Title & Encumbrance Shield */}
                <div
                  className={`rounded-xl p-4 border text-xs ${
                    selectedEncumbranceStatus === 'CLEAR'
                      ? 'bg-soft-sage/55 dark:bg-luminous-mint/10 border-mint-emerald/40 text-on-soft-sage dark:text-luminous-mint'
                      : 'bg-soft-coral/60 dark:bg-soft-coral/15 border-[#EF4444]/45 text-on-soft-coral dark:text-soft-coral'
                  }`}
                >
                  <div className="font-headline text-title-md flex items-center gap-2">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      {selectedEncumbranceStatus === 'CLEAR' ? 'shield' : 'gpp_bad'}
                    </span>
                    <span>
                      Title &amp; Encumbrance Shield:{' '}
                      {selectedEncumbranceStatus.replace(/_/g, ' ')}
                    </span>
                  </div>
                  {selected.encumbranceSummary && (
                    <p className="mt-1 font-mono">
                      {[
                        selected.encumbranceSummary.authorityOrBank
                          ? `Authority/Bank: ${selected.encumbranceSummary.authorityOrBank}`
                          : null,
                        selected.encumbranceSummary.referenceNo
                          ? `Ref: ${selected.encumbranceSummary.referenceNo}`
                          : null,
                        selected.encumbranceSummary.remarks || null,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  )}
                </div>

                {/* Revenue & Chaturseem Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline p-3">
                    <span className="text-light-on-surface-variant block">
                      Area
                    </span>
                    <strong className="font-mono">
                      {selected.area ?? '—'} {selected.areaUnit || ''}
                    </strong>
                    {selected.areaSqm != null && (
                      <span className="block font-mono text-[11px] text-light-on-surface-variant">
                        {Math.round(selected.areaSqm).toLocaleString('en-IN')} sq.m
                      </span>
                    )}
                  </div>
                  <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline p-3">
                    <span className="text-light-on-surface-variant block">
                      Occupancy Class
                    </span>
                    <strong className="font-mono">
                      {selected.occupancyClass || 'CLASS_I'}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline p-3">
                    <span className="text-light-on-surface-variant block">
                      Land Use Type
                    </span>
                    <strong className="font-mono">
                      {selected.landUseType || 'AGRICULTURAL_DRYLAND'}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline p-3">
                    <span className="text-light-on-surface-variant block">
                      Khata No.
                    </span>
                    <strong className="font-mono">
                      {selected.khataNumber || 'N/A'}
                    </strong>
                  </div>
                </div>

                {selectedChaturseem && (
                  <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline p-3 text-xs">
                    <span className="font-label font-semibold block mb-1">
                      Chaturseem (4-Side Adjoining Boundaries)
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                      <span>N: {selectedChaturseem.north || '—'}</span>
                      <span>S: {selectedChaturseem.south || '—'}</span>
                      <span>E: {selectedChaturseem.east || '—'}</span>
                      <span>W: {selectedChaturseem.west || '—'}</span>
                    </div>
                  </div>
                )}

                {/* Verified Building Sanction Certificates */}
                <div className="flex flex-col gap-2">
                  <h3 className="font-headline text-title-md">
                    Sanctioned Building Permissions (CC / OC) (
                    {sanctionedPermits.length})
                  </h3>
                  {sanctionedPermits.length === 0 ? (
                    <p className="text-xs text-light-on-surface-variant">
                      No sanctioned building permits recorded for this parcel.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {sanctionedPermits.map((bp) => (
                        <div
                          key={bp.id}
                          className="rounded-lg bg-soft-sage/40 dark:bg-luminous-mint/10 border border-mint-emerald/35 p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="font-mono">{bp.permitNumber}</strong>
                            <StatusBadge status={bp.status} />
                          </div>
                          <p className="font-semibold mt-1">{bp.projectTitle}</p>
                          <p className="font-mono text-[11px] text-light-on-surface-variant mt-0.5">
                            FSI {(Number(bp.proposedFsi) || 0).toFixed(2)}/
                            {(Number(bp.permissibleFsi) || 1.1).toFixed(2)} •{' '}
                            {bp.numberOfFloors || 1} Floors
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      <BulkPlotImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onSuccess={() => runSearch(query.trim())}
      />
    </div>
  );
};
