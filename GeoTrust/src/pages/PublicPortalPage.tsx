import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type L from 'leaflet';
import { publicService } from '../services/publicService';
import { PublicParcelSearchResult, ViewportBoundsQuery } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import {
  precomputeParcelMeta,
  useViewportParcels,
} from '../hooks/useViewportParcels';
import { BaseParcelMap } from '../components/map/BaseParcelMap';
import { ParcelPolygonLayer } from '../components/map/ParcelPolygonLayer';
import { FlyTarget } from '../components/map/MapLocationSearch';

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
  const [activeSearchText, setActiveSearchText] = useState(initialQuery.trim());
  const [searchResults, setSearchResults] = useState<PublicParcelSearchResult[]>(
    []
  );
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selected, setSelected] = useState<PublicParcelSearchResult | null>(
    null
  );
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const isTextSearchMode = activeSearchText.length > 0;

  const viewportState = useViewportParcels<PublicParcelSearchResult>({
    enabled: !isTextSearchMode,
    minZoom: 13,
    debounceMs: 300,
    limit: 250,
    initialZoom: 8,
    fetchViewport: useCallback(
      async (bounds: ViewportBoundsQuery, signal: AbortSignal) => {
        const res = await publicService.searchParcels(bounds, signal);
        return res.success && Array.isArray(res.data) ? res.data : [];
      },
      []
    ),
    fetchRegionCounts: useCallback(async (signal: AbortSignal) => {
      const res = await publicService.getRegionCounts(signal);
      return res.success && Array.isArray(res.data) ? res.data : [];
    }, []),
  });

  const runTextSearch = useCallback(async (searchText: string) => {
    const trimmed = searchText.trim();
    setActiveSearchText(trimmed);
    if (!trimmed) {
      setSearchResults([]);
      setSearchError(null);
      return;
    }

    setSearching(true);
    setSearchError(null);
    try {
      const res = await publicService.searchParcels({ q: trimmed, limit: 150 });
      if (res.success && Array.isArray(res.data)) {
        setSearchResults(res.data);
        const first = res.data[0] || null;
        setSelected(first);
        if (first) {
          const lat = first.centroid?.lat ?? (first.latitude != null ? Number(first.latitude) : null);
          const lng = first.centroid?.lng ?? (first.longitude != null ? Number(first.longitude) : null);
          if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
            setFlyTarget({ lat, lng, zoom: 16, nonce: Date.now() });
          }
        }
      }
    } catch (err: any) {
      setSearchError(
        err.response?.data?.message || 'Failed to search title & ULPIN registry.'
      );
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (initialQuery.trim()) {
      runTextSearch(initialQuery);
    }
  }, []);

  // Keep selected item synced with viewport list when zooming into a region
  const visibleParcelsList = useMemo(() => {
    if (isTextSearchMode) return searchResults;
    return viewportState.parcels.map((p) => p.item);
  }, [isTextSearchMode, searchResults, viewportState.parcels]);

  useEffect(() => {
    if (visibleParcelsList.length === 0) {
      if (isTextSearchMode) setSelected(null);
      return;
    }
    if (!selected || !visibleParcelsList.some((r) => r.id === selected.id)) {
      setSelected(visibleParcelsList[0]);
    }
  }, [isTextSearchMode, selected, visibleParcelsList]);

  const mapParcelMetas = useMemo(() => {
    if (isTextSearchMode) {
      return precomputeParcelMeta(searchResults);
    }
    return viewportState.parcels;
  }, [isTextSearchMode, searchResults, viewportState.parcels]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setSearchParams(trimmed ? { q: trimmed } : {});
    runTextSearch(trimmed);
  };

  const handleClearSearch = () => {
    setQuery('');
    setActiveSearchText('');
    setSearchResults([]);
    setSearchError(null);
    setSearchParams({});
  };

  const getUniversalPolygonStyle = useCallback(
    (rec: PublicParcelSearchResult, isSelected: boolean): L.PathOptions => {
      const enc = (rec.encumbranceStatus || 'CLEAR').toUpperCase();
      const verif = (rec.verificationStatus || 'UNVERIFIED').toUpperCase();

      let fillColor = '#f59e0b';
      if (
        enc === 'GOVT_ACQUISITION_FREEZE' ||
        enc === 'COURT_STAY' ||
        verif === 'REJECTED'
      ) {
        fillColor = '#ef4444';
      } else if (verif === 'APPROVED' && enc === 'CLEAR') {
        fillColor = '#10b981';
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
    },
    []
  );

  const handleSelectParcel = useCallback((parcel: PublicParcelSearchResult) => {
    setSelected(parcel);
    itemRefs.current[parcel.id]?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  }, []);

  const focusParcelOnMap = (parcel: PublicParcelSearchResult) => {
    setSelected(parcel);
    const lat =
      parcel.centroid?.lat ??
      (parcel.latitude != null ? Number(parcel.latitude) : null);
    const lng =
      parcel.centroid?.lng ??
      (parcel.longitude != null ? Number(parcel.longitude) : null);
    if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
      setFlyTarget({ lat, lng, zoom: 17, nonce: Date.now() });
    }
  };

  const selectedChaturseem = selected ? parseChaturseem(selected.chaturseem) : null;
  const selectedEncumbranceStatus = selected?.encumbranceStatus || 'CLEAR';
  const sanctionedPermits = Array.isArray(selected?.sanctionedBuildingPermits)
    ? selected!.sanctionedBuildingPermits
    : [];

  const legendHud = (
    <>
      <span className="inline-flex items-center gap-1">
        <span className="w-2 h-2 rounded-full bg-[#10b981]" />
        Approved &amp; Clear
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="w-2 h-2 rounded-full bg-[#f59e0b]" />
        Mortgage / Pending
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="w-2 h-2 rounded-full bg-[#ef4444]" />
        Stay / Freeze
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="w-2 h-2 rounded-full bg-[#22d3ee]" />
        Selected
      </span>
    </>
  );

  const errorBanner = searchError || viewportState.error;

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

        <h1 className="font-display text-headline-lg text-white">
          Verify Land Title, Encumbrances &amp; Building Sanctions
        </h1>
        <p className="font-body text-body-md text-white/80 max-w-2xl">
          Zoom into any city/taluka or use Quick Jump to stream viewport land parcels onto the GPU Canvas map, or search directly by 14-digit ULPIN, Survey No., Village, or Landowner.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter 14-digit ULPIN, Survey No. (e.g. 142/A-1), or Village..."
            className="flex-1 px-5 py-3 rounded-full bg-white text-[#0F292E] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-luminous-mint"
          />
          {isTextSearchMode && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="px-4 py-3 rounded-full bg-white/15 text-white font-label text-sm hover:bg-white/25"
            >
              Clear Filter
            </button>
          )}
          <button
            type="submit"
            disabled={searching}
            className="px-6 py-3 rounded-full bg-mint-emerald text-on-mint-emerald font-label text-label-lg font-semibold hover:opacity-95 disabled:opacity-50"
          >
            {searching ? 'Searching...' : 'Verify Title'}
          </button>
        </form>
      </section>

      {errorBanner && (
        <div className="rounded-xl bg-soft-coral border border-on-soft-coral/35 p-4 text-on-soft-coral text-sm">
          {errorBanner}
        </div>
      )}

      {/* Universal Canvas Map Explorer */}
      <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            {isTextSearchMode
              ? `Search Matches (${visibleParcelsList.length})`
              : viewportState.isZoomedOut
              ? 'Regional Overview (Select a District Pin or Quick Jump)'
              : `Viewport Land Parcels (${visibleParcelsList.length})`}
          </span>

          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setFlyTarget({
                  lat: 19.25,
                  lng: 74.2,
                  zoom: 8,
                  nonce: Date.now(),
                })
              }
              className="px-3 py-1.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-label text-xs hover:border-mint-emerald"
            >
              Regional Overview
            </button>
            <button
              type="button"
              disabled={!selected}
              onClick={() => selected && focusParcelOnMap(selected)}
              className="px-3 py-1.5 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-xs font-semibold disabled:opacity-45"
            >
              Focus Selected Plot
            </button>
          </div>
        </div>

        <BaseParcelMap
          center={[19.25, 74.2]}
          zoom={8}
          height="400px"
          minParcelZoom={13}
          currentZoom={isTextSearchMode ? Math.max(15, viewportState.zoom) : viewportState.zoom}
          parcelCountInView={mapParcelMetas.length}
          loadingParcels={searching || viewportState.loading}
          regionCounts={isTextSearchMode ? [] : viewportState.regionCounts}
          onViewportChange={viewportState.handleViewportChange}
          externalFlyTarget={flyTarget}
          bottomLeftHud={legendHud}
        >
          <ParcelPolygonLayer
            parcels={mapParcelMetas}
            zoom={isTextSearchMode ? Math.max(15, viewportState.zoom) : viewportState.zoom}
            visibleBounds={isTextSearchMode ? null : viewportState.visibleBounds}
            selectedId={selected?.id ?? null}
            minRenderZoom={isTextSearchMode ? 1 : 13}
            inlineLabelZoom={15}
            getPolygonStyle={getUniversalPolygonStyle}
            onSelectParcel={handleSelectParcel}
          />
        </BaseParcelMap>
      </section>

      {searching ? (
        <LoadingSpinner message="Querying universal ULPIN registry..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-gutter-lg items-start">
          {/* Left Result / Region List */}
          <div className="flex flex-col gap-2 max-h-[640px] overflow-y-auto pr-1">
            {!isTextSearchMode && viewportState.isZoomedOut ? (
              <>
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface px-1">
                  Regions ({viewportState.regionCounts.length})
                </h2>
                {viewportState.regionCounts.map((reg) => (
                  <button
                    key={reg.district}
                    type="button"
                    onClick={() =>
                      setFlyTarget({
                        lat: reg.lat,
                        lng: reg.lng,
                        zoom: 14,
                        nonce: Date.now(),
                      })
                    }
                    className="text-left rounded-xl p-4 border bg-light-surface-container dark:bg-dark-surface-container border-light-outline dark:border-dark-outline hover:border-mint-emerald flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-headline text-title-md block">
                        {reg.district} District
                      </span>
                      <span className="font-body text-xs text-light-on-surface-variant">
                        Click to zoom &amp; stream parcels
                      </span>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-soft-sage dark:bg-luminous-mint/15 font-mono text-xs font-bold text-deep-emerald dark:text-luminous-mint">
                      {reg.count} plots
                    </span>
                  </button>
                ))}
              </>
            ) : visibleParcelsList.length === 0 ? (
              <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-8 text-center text-xs text-light-on-surface-variant">
                No parcels found in this area or search query. Pan the map or adjust your query.
              </div>
            ) : (
              <>
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface px-1 sticky top-0 bg-light-surface dark:bg-dark-surface py-1 z-10">
                  Registry Parcels ({visibleParcelsList.length})
                </h2>
                {visibleParcelsList.map((item) => {
                  const active = selected?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        itemRefs.current[item.id] = el;
                      }}
                      type="button"
                      onClick={() => focusParcelOnMap(item)}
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
              </>
            )}
          </div>

          {/* Detailed Inspection Card */}
          {selected ? (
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
                  <span className="text-light-on-surface-variant block">Area</span>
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
          ) : (
            <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-12 text-center text-sm text-light-on-surface-variant">
              Select a district pin or Quick Jump city on the map above to inspect individual parcel titles, 14-digit ULPINs, encumbrance shields, and Bandhkam sanctions.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
