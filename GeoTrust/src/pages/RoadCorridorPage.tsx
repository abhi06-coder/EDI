import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { propertyService } from '../services/propertyService';
import { roadService } from '../services/roadService';
import {
  AffectedParcelImpact,
  CorridorAnalysisResult,
  ImpactSeverity,
  NearbyBoundary,
  RoadCorridor,
  RoadType,
  RoadWaypoint,
} from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { RoadCorridorMap } from '../components/map/RoadCorridorMap';

const WIDTH_PRESETS: { label: string; width: number; roadType: RoadType }[] = [
  { label: '9m Village', width: 9, roadType: 'VILLAGE_ROAD' },
  { label: '12m DP Road', width: 12, roadType: 'DP_ROAD' },
  { label: '18m MDR', width: 18, roadType: 'DISTRICT_ROAD' },
  { label: '30m State Hwy', width: 30, roadType: 'STATE_HIGHWAY' },
  { label: '60m NHAI', width: 60, roadType: 'NATIONAL_HIGHWAY' },
];

const ROAD_TYPE_LABELS: { value: RoadType; label: string }[] = [
  { value: 'VILLAGE_ROAD', label: 'Village Road (Gram Marg)' },
  { value: 'DP_ROAD', label: 'Development Plan (DP) Road' },
  { value: 'DISTRICT_ROAD', label: 'Major District Road (MDR)' },
  { value: 'STATE_HIGHWAY', label: 'State Highway (SH)' },
  { value: 'NATIONAL_HIGHWAY', label: 'National Highway (NHAI)' },
];

function getSeverityBadge(severity: ImpactSeverity) {
  if (severity === 'FULL_ACQUISITION') {
    return {
      label: 'Full Acquisition',
      cls: 'bg-[#EF4444]/15 text-[#DC2626] dark:text-[#FCA5A5] border border-[#EF4444]/40',
    };
  }
  if (severity === 'MAJOR_IMPACT') {
    return {
      label: 'Major Impact',
      cls: 'bg-warm-sand text-on-warm-sand dark:bg-warm-gold/15 dark:text-warm-gold border border-[#F59E0B]/40',
    };
  }
  return {
    label: 'Partial Widening',
    cls: 'bg-soft-sky text-on-soft-sky dark:bg-soft-sky/15 dark:text-soft-sky border border-on-soft-sky/25',
  };
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const RoadCorridorPage: React.FC = () => {
  const { user } = useAuth();
  const { confirm } = useToast();
  const canEdit =
    user?.role === 'VERIFICATION_OFFICER' || user?.role === 'ADMIN';

  const [nearbyParcels, setNearbyParcels] = useState<NearbyBoundary[]>([]);
  const [savedCorridors, setSavedCorridors] = useState<RoadCorridor[]>([]);
  const [selectedRoadId, setSelectedRoadId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // Planner / Active Corridor Form State
  const [name, setName] = useState('');
  const [roadCode, setRoadCode] = useState('');
  const [roadType, setRoadType] = useState<RoadType>('DP_ROAD');
  const [widthMeters, setWidthMeters] = useState<number>(18);
  const [waypoints, setWaypoints] = useState<RoadWaypoint[]>([]);

  // Analysis & Feedback State
  const [analysis, setAnalysis] = useState<CorridorAnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Table & Map Sync State
  const [tableSearch, setTableSearch] = useState('');
  const [focusedParcelId, setFocusedParcelId] = useState<string | null>(null);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [noticeParcel, setNoticeParcel] = useState<AffectedParcelImpact | null>(
    null
  );

  const analyzeReqIdRef = useRef(0);
  const mapSectionRef = useRef<HTMLDivElement>(null);

  const loadCorridorDetails = useCallback(async (roadId: string) => {
    setError(null);
    setAnalyzing(true);
    try {
      const res = await roadService.getCorridorById(roadId);
      if (res.success && res.data) {
        const { corridor, analysis: liveAnalysis } = res.data;
        setSelectedRoadId(corridor.id);
        setName(corridor.name);
        setRoadCode(corridor.roadCode || '');
        setRoadType(corridor.roadType);
        setWidthMeters(corridor.widthMeters);
        setWaypoints(corridor.centerline || []);
        setAnalysis(liveAnalysis);
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to load road corridor details.'
      );
    } finally {
      setAnalyzing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      propertyService.getNearbyBoundaries(),
      roadService.getCorridors(),
    ])
      .then(([parcelsRes, roadsRes]) => {
        if (!active) return;

        if (
          parcelsRes.status === 'fulfilled' &&
          parcelsRes.value.success &&
          Array.isArray(parcelsRes.value.data)
        ) {
          setNearbyParcels(parcelsRes.value.data);
        }

        if (
          roadsRes.status === 'fulfilled' &&
          roadsRes.value.success &&
          Array.isArray(roadsRes.value.data)
        ) {
          const list = roadsRes.value.data;
          setSavedCorridors(list);
          if (list.length > 0 && !canEdit) {
            loadCorridorDetails(list[0].id);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [canEdit, loadCorridorDetails]);

  const runLiveAnalysis = useCallback(
    async (pts: RoadWaypoint[], width: number) => {
      if (!canEdit || pts.length < 2 || !Number.isFinite(width) || width < 2) {
        if (pts.length < 2) setAnalysis(null);
        return;
      }

      const reqId = ++analyzeReqIdRef.current;
      setAnalyzing(true);
      setError(null);

      try {
        const res = await roadService.analyzeCorridor({
          centerline: pts,
          widthMeters: width,
        });
        if (reqId === analyzeReqIdRef.current && res.success) {
          setAnalysis(res.data);
        }
      } catch (err: any) {
        if (reqId === analyzeReqIdRef.current) {
          setError(
            err.response?.data?.message || 'Spatial corridor analysis failed.'
          );
        }
      } finally {
        if (reqId === analyzeReqIdRef.current) {
          setAnalyzing(false);
        }
      }
    },
    [canEdit]
  );

  // Auto-recompute intersection when waypoints or width change in draft mode
  useEffect(() => {
    if (!canEdit || selectedRoadId) return undefined;
    if (waypoints.length < 2) {
      setAnalysis(null);
      return undefined;
    }

    const timer = window.setTimeout(() => {
      runLiveAnalysis(waypoints, widthMeters);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [canEdit, selectedRoadId, waypoints, widthMeters, runLiveAnalysis]);

  const handleResetToNewProject = () => {
    setSelectedRoadId('');
    setName('');
    setRoadCode('');
    setRoadType('DP_ROAD');
    setWidthMeters(18);
    setWaypoints([]);
    setAnalysis(null);
    setError(null);
    setBanner(null);
  };

  const handleAddWaypoint = useCallback((pt: RoadWaypoint) => {
    setSelectedRoadId('');
    setWaypoints((prev) => [...prev, pt]);
  }, []);

  const handleUpdateWaypoint = useCallback(
    (index: number, pt: RoadWaypoint) => {
      setSelectedRoadId('');
      setWaypoints((prev) => prev.map((w, i) => (i === index ? pt : w)));
    },
    []
  );

  const handleUndoWaypoint = () => {
    setSelectedRoadId('');
    setWaypoints((prev) => prev.slice(0, -1));
  };

  const handleClearWaypoints = () => {
    setSelectedRoadId('');
    setWaypoints([]);
    setAnalysis(null);
  };

  const handleSaveCorridor = async (notifyOwners: boolean) => {
    setError(null);
    setBanner(null);

    if (name.trim().length < 3) {
      setError('Please enter a Road Project Name (at least 3 characters).');
      return;
    }
    if (waypoints.length < 2) {
      setError(
        'Please place at least 2 centerline waypoints on the satellite map.'
      );
      return;
    }
    if (!Number.isFinite(widthMeters) || widthMeters < 2 || widthMeters > 200) {
      setError('Right-of-Way width must be between 2 and 200 meters.');
      return;
    }

    setSaving(true);
    try {
      const res = await roadService.createCorridor({
        name: name.trim(),
        roadCode: roadCode.trim() || undefined,
        roadType,
        widthMeters,
        centerline: waypoints,
        notifyOwners,
      });

      if (res.success && res.data) {
        const { corridor, analysis: savedAnalysis } = res.data;
        setAnalysis(savedAnalysis);
        setSelectedRoadId(corridor.id);
        setSavedCorridors((prev) => [
          { ...corridor, summary: savedAnalysis.summary },
          ...prev,
        ]);
        setBanner(
          notifyOwners
            ? `Saved "${corridor.name}" and dispatched acquisition notifications to ${savedAnalysis.summary.affectedCount} affected parcel record(s).`
            : `Saved road alignment "${corridor.name}".`
        );
      } else {
        setError(res.message || 'Failed to save road project.');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error saving road corridor.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCorridor = async () => {
    if (!selectedRoadId) return;
    const confirmed = await confirm({
      title: 'Delete Road Alignment',
      message: `Delete saved road project "${name}"? This removes the corridor proposal from the registry.`,
      confirmLabel: 'Delete Road',
      danger: true,
    });
    if (!confirmed) return;

    setDeleting(true);
    setError(null);
    try {
      const res = await roadService.deleteCorridor(selectedRoadId);
      if (res.success) {
        setSavedCorridors((prev) =>
          prev.filter((r) => r.id !== selectedRoadId)
        );
        handleResetToNewProject();
        setBanner('Road corridor project deleted.');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to delete road project.');
    } finally {
      setDeleting(false);
    }
  };

  const affectedParcels = analysis?.affectedParcels || [];

  const myAffectedParcels = useMemo(() => {
    if (!user?.id) return [];
    return affectedParcels.filter((p) => p.owner?.id === user.id);
  }, [affectedParcels, user?.id]);

  const filteredAffectedParcels = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return affectedParcels;
    return affectedParcels.filter((p) =>
      [
        p.surveyNumber,
        p.owner?.fullName,
        p.owner?.email,
        p.owner?.phone,
        p.village,
        p.taluka,
        p.district,
        p.impactSeverity,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }, [affectedParcels, tableSearch]);

  const handleLocateOnMap = (propertyId: string) => {
    setFocusedParcelId(propertyId);
    setFocusTrigger((prev) => prev + 1);
    mapSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  };

  const handleDownloadCsv = () => {
    if (affectedParcels.length === 0) return;

    const headers = [
      'Chainage #',
      'Chainage (m)',
      'Survey / Plot No.',
      'Owner Name',
      'Phone',
      'Email',
      'Village',
      'Taluka',
      'District',
      'Total Plot (Guntha)',
      'Total Plot (Sq.m)',
      'Affected Area (Guntha)',
      'Affected Area (Sq.m)',
      'Affected Area (Acres)',
      'Impact %',
      'Impact Severity',
    ];

    const rows = affectedParcels.map((p) => [
      p.chainageIndex,
      p.chainageMeters,
      p.surveyNumber,
      p.owner?.fullName || 'Unassigned',
      p.owner?.phone || '',
      p.owner?.email || '',
      p.village || '',
      p.taluka || '',
      p.district,
      p.totalParcelAreaGuntha,
      p.totalParcelAreaSqm,
      p.affectedAreaGuntha,
      p.affectedAreaSqm,
      p.affectedAreaAcres,
      p.affectedPercentage,
      p.impactSeverity,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = (name || 'road-corridor')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    link.download = `${safeName}-row-impact-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <LoadingSpinner message="Loading Right-of-Way corridor engine..." />;
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <div className="inline-flex w-fit items-center gap-2 px-3 py-1 rounded-full bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/30 font-label text-label-sm text-on-soft-sage dark:text-luminous-mint">
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              add_road
            </span>
            <span>
              {canEdit
                ? 'RoW Land Acquisition & Corridor Impact Engine'
                : 'Proposed Road Alignments & Parcel Impact'}
            </span>
          </div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            {canEdit
              ? 'Road Alignment & Right-of-Way Planner'
              : 'Proposed Roads & Land Impact'}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {canEdit
              ? 'Draw proposed road centerlines on satellite imagery, buffer Right-of-Way corridors, quantify exact Guntha impact, and notify affected landowners.'
              : 'Inspect official proposed road alignments and check whether your registered land parcels fall within a Right-of-Way acquisition corridor.'}
          </p>
        </div>

        {/* Saved Road Projects Selector */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Select saved road project"
            value={selectedRoadId}
            onChange={(e) => {
              const id = e.target.value;
              if (!id) {
                if (canEdit) handleResetToNewProject();
                return;
              }
              loadCorridorDetails(id);
            }}
            className="min-w-[240px] px-4 py-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
          >
            <option value="">
              {canEdit
                ? `-- Select Saved Road (${savedCorridors.length}) --`
                : savedCorridors.length > 0
                ? `-- Select Proposed Road (${savedCorridors.length}) --`
                : 'No proposed roads published yet'}
            </option>
            {savedCorridors.map((road) => (
              <option key={road.id} value={road.id}>
                {road.name} ({road.widthMeters}m •{' '}
                {road.summary?.affectedCount ?? 0} parcels)
              </option>
            ))}
          </select>

          {canEdit && (
            <button
              type="button"
              onClick={handleResetToNewProject}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-label-sm shadow-sm hover:opacity-95 transition"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                add
              </span>
              <span>New Alignment</span>
            </button>
          )}
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/35 px-gutter-md py-3 text-on-soft-coral dark:text-soft-coral font-body text-body-sm flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="font-bold px-1"
            aria-label="Dismiss error"
          >
            &times;
          </button>
        </div>
      )}

      {banner && (
        <div
          role="status"
          className="rounded-xl bg-soft-sage/80 dark:bg-luminous-mint/15 border border-mint-emerald/40 px-gutter-md py-3 text-on-soft-sage dark:text-luminous-mint font-body text-body-sm flex items-center justify-between gap-2"
        >
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="font-bold px-1"
            aria-label="Dismiss notification"
          >
            &times;
          </button>
        </div>
      )}

      {/* Citizen Alert Banner if logged-in citizen owns an affected parcel */}
      {!canEdit && myAffectedParcels.length > 0 && (
        <div
          role="alert"
          className="rounded-xl bg-soft-coral/60 dark:bg-soft-coral/15 border-2 border-[#EF4444]/60 p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <span
              className="material-symbols-outlined text-[#DC2626] dark:text-[#FCA5A5] text-title-lg mt-0.5"
              aria-hidden="true"
            >
              warning
            </span>
            <div>
              <p className="font-headline text-title-md text-[#991B1B] dark:text-[#FECACA]">
                Your Property Intersects This Proposed Road Corridor
              </p>
              <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface mt-0.5">
                {myAffectedParcels
                  .map(
                    (p) =>
                      `Survey ${p.surveyNumber}: ${p.affectedAreaGuntha} Guntha (${p.affectedPercentage}%)`
                  )
                  .join(' • ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleLocateOnMap(myAffectedParcels[0].propertyId)}
            className="px-4 py-2 rounded-full bg-[#EF4444] text-white font-label text-label-sm shrink-0 hover:opacity-95"
          >
            Zoom to My Parcel
          </button>
        </div>
      )}

      {/* Main Split Workspace: Controls (Left) + Satellite Corridor Map (Right) */}
      <section className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-gutter-lg items-start">
        {/* Left Control Panel */}
        <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline dark:border-dark-outline">
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              {canEdit ? 'Corridor Parameters' : 'Selected Road Details'}
            </h2>
            {selectedRoadId && canEdit && (
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteCorridor}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-soft-coral/60 dark:bg-soft-coral/15 text-on-soft-coral dark:text-soft-coral font-label text-xs hover:opacity-90 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  delete
                </span>
                <span>{deleting ? 'Deleting...' : 'Delete'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Road Project Name *
            </label>
            <input
              type="text"
              readOnly={!canEdit}
              value={name}
              onChange={(e) => {
                setSelectedRoadId('');
                setName(e.target.value);
              }}
              placeholder="e.g., Kondhwa–Undri 18m DP Link Road"
              className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald read-only:opacity-80"
            />
          </div>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Road Code
              </label>
              <input
                type="text"
                readOnly={!canEdit}
                value={roadCode}
                onChange={(e) => {
                  setSelectedRoadId('');
                  setRoadCode(e.target.value);
                }}
                placeholder="DP-RD-2026-01"
                className="w-full px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald read-only:opacity-80"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                RoW Width (m)
              </label>
              <input
                type="number"
                min={2}
                max={200}
                step={0.5}
                readOnly={!canEdit}
                value={widthMeters}
                onChange={(e) => {
                  setSelectedRoadId('');
                  const val = parseFloat(e.target.value);
                  setWidthMeters(Number.isFinite(val) ? val : 18);
                }}
                className="w-full px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald read-only:opacity-80 tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Road Classification
            </label>
            <select
              disabled={!canEdit}
              value={roadType}
              onChange={(e) => {
                setSelectedRoadId('');
                setRoadType(e.target.value as RoadType);
              }}
              className="w-full px-3 py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald disabled:opacity-80"
            >
              {ROAD_TYPE_LABELS.map((rt) => (
                <option key={rt.value} value={rt.value}>
                  {rt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Right-of-Way Width Preset Pills */}
          {canEdit && (
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Quick RoW Width Presets
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WIDTH_PRESETS.map((preset) => {
                  const active = widthMeters === preset.width;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setSelectedRoadId('');
                        setWidthMeters(preset.width);
                        setRoadType(preset.roadType);
                      }}
                      className={`px-3 py-1.5 rounded-full font-label text-xs transition-colors ${
                        active
                          ? 'bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald shadow-sm'
                          : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-mint-emerald'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Waypoints Controls */}
          <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Centerline Waypoints
              </span>
              <span className="font-mono text-deep-emerald dark:text-luminous-mint tabular-nums font-semibold">
                {waypoints.length} pts {analyzing ? '• Analyzing...' : ''}
              </span>
            </div>

            {canEdit ? (
              <>
                <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Click on the satellite map to place road centerline points, and drag waypoints to curve the alignment.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={waypoints.length === 0}
                    onClick={handleUndoWaypoint}
                    className="flex-1 px-3 py-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald disabled:opacity-40"
                  >
                    Undo Last Point
                  </button>
                  <button
                    type="button"
                    disabled={waypoints.length === 0}
                    onClick={handleClearWaypoints}
                    className="flex-1 px-3 py-1.5 rounded-full border border-on-soft-coral/35 text-on-soft-coral dark:text-soft-coral font-label text-xs hover:bg-soft-coral/20 disabled:opacity-40"
                  >
                    Clear Road
                  </button>
                </div>
              </>
            ) : (
              <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Read-only citizen view. Select any published road project above to inspect affected parcels.
              </p>
            )}
          </div>

          {/* Action Buttons */}
          {canEdit && (
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={waypoints.length < 2 || analyzing}
                onClick={() => runLiveAnalysis(waypoints, widthMeters)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-forest-slate dark:bg-dark-surface text-on-forest-slate dark:text-dark-on-surface border border-forest-slate dark:border-dark-outline-variant font-label text-label-sm hover:opacity-95 disabled:opacity-45 transition"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  analytics
                </span>
                <span>
                  {analyzing ? 'Analyzing Corridor...' : 'Analyze Alignment'}
                </span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={saving || waypoints.length < 2}
                  onClick={() => handleSaveCorridor(false)}
                  className="px-3.5 py-2.5 rounded-full border border-mint-emerald dark:border-luminous-mint text-deep-emerald dark:text-luminous-mint font-label text-xs hover:bg-soft-sage/50 dark:hover:bg-luminous-mint/10 disabled:opacity-45 transition"
                >
                  {saving ? 'Saving...' : 'Save Draft'}
                </button>
                <button
                  type="button"
                  disabled={saving || waypoints.length < 2}
                  onClick={() => handleSaveCorridor(true)}
                  className="px-3.5 py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm hover:opacity-95 disabled:opacity-45 transition"
                >
                  {saving ? 'Saving...' : 'Save & Notify Owners'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Satellite Map Canvas */}
        <div
          ref={mapSectionRef}
          className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-md flex flex-col gap-gutter-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-title-md text-mint-emerald dark:text-luminous-mint"
                aria-hidden="true"
              >
                satellite_alt
              </span>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Esri Satellite Corridor Map
              </h2>
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {nearbyParcels.length} Registered Parcels • {widthMeters}m RoW
            </span>
          </div>

          <RoadCorridorMap
            waypoints={waypoints}
            widthMeters={widthMeters}
            corridorPolygon={analysis?.corridorPolygon || null}
            nearbyParcels={nearbyParcels}
            affectedParcels={affectedParcels}
            canEdit={canEdit}
            focusedParcelId={focusedParcelId}
            focusTrigger={focusTrigger}
            onAddWaypoint={handleAddWaypoint}
            onUpdateWaypoint={handleUpdateWaypoint}
            onUndoWaypoint={handleUndoWaypoint}
            height="540px"
          />
        </div>
      </section>

      {/* 4 Impact Summary KPI Cards */}
      <section
        aria-label="Corridor impact summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg"
      >
        <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex items-center justify-between gap-3">
          <div>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Road Length
            </span>
            <p className="font-display text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums mt-0.5">
              {analysis ? `${analysis.totalLengthMeters.toLocaleString()} m` : '0 m'}
            </p>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {analysis
                ? `${(analysis.totalLengthMeters / 1000).toFixed(3)} km`
                : '0.000 km'}
            </span>
          </div>
          <div className="w-11 h-11 rounded-full bg-soft-sky dark:bg-soft-sky/15 text-on-soft-sky dark:text-soft-sky flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              straighten
            </span>
          </div>
        </article>

        <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex items-center justify-between gap-3">
          <div>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Corridor Footprint
            </span>
            <p className="font-display text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums mt-0.5">
              {analysis ? `${analysis.corridorAreaAcres} Ac` : '0 Ac'}
            </p>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {analysis ? `${analysis.corridorAreaGuntha} Guntha` : '0 Guntha'}
            </span>
          </div>
          <div className="w-11 h-11 rounded-full bg-warm-sand dark:bg-warm-gold/15 text-on-warm-sand dark:text-warm-gold flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              crop_landscape
            </span>
          </div>
        </article>

        <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex items-center justify-between gap-3">
          <div>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Affected Parcels
            </span>
            <p className="font-display text-headline-lg text-[#DC2626] dark:text-[#FCA5A5] tabular-nums mt-0.5">
              {analysis?.summary.affectedCount ?? 0}
            </p>
            <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {analysis
                ? `${analysis.summary.fullAcquisitionCount} Full • ${analysis.summary.majorImpactCount} Major • ${analysis.summary.partialWideningCount} Partial`
                : 'Draw 2+ waypoints'}
            </span>
          </div>
          <div className="w-11 h-11 rounded-full bg-soft-coral dark:bg-soft-coral/15 text-on-soft-coral dark:text-soft-coral flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              layers
            </span>
          </div>
        </article>

        <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex items-center justify-between gap-3">
          <div>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Private Land Affected
            </span>
            <p className="font-display text-headline-lg text-deep-emerald dark:text-luminous-mint tabular-nums mt-0.5">
              {analysis ? `${analysis.summary.totalAffectedGuntha} g` : '0 g'}
            </p>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {analysis
                ? `${analysis.summary.totalAffectedSqm.toLocaleString()} sq.m`
                : '0 sq.m'}
            </span>
          </div>
          <div className="w-11 h-11 rounded-full bg-soft-sage dark:bg-luminous-mint/15 text-deep-emerald dark:text-luminous-mint flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              square_foot
            </span>
          </div>
        </article>
      </section>

      {/* Affected Landowners Table (Road-Chainage Order) */}
      <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-0.5">
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Affected Landowners &amp; Parcel Impact ({filteredAffectedParcels.length})
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Ordered sequentially along road chainage from Start (S) to End (E)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <span
                className="material-symbols-outlined text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Search survey, owner, village..."
                aria-label="Search affected parcels"
                className="pl-9 pr-4 py-2 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
              />
            </div>

            <button
              type="button"
              disabled={affectedParcels.length === 0}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-label-sm shadow-sm hover:opacity-95 disabled:opacity-45 transition"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                download
              </span>
              <span>Download CSV Report</span>
            </button>
          </div>
        </header>

        {filteredAffectedParcels.length === 0 ? (
          <div className="p-10 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-body-md">
            {waypoints.length < 2
              ? 'Place at least 2 centerline waypoints on the map (or select a saved road) to compute Right-of-Way parcel impacts.'
              : 'No registered parcel boundaries intersect this road corridor.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1040px]">
              <thead>
                <tr className="border-b border-light-outline dark:border-dark-outline">
                  <th className="py-3 pr-3 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Chainage #
                  </th>
                  <th className="py-3 px-3 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Survey / Plot No.
                  </th>
                  <th className="py-3 px-3 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Owner Name
                  </th>
                  <th className="py-3 px-3 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Phone &amp; Email
                  </th>
                  <th className="py-3 px-3 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Village / Taluka
                  </th>
                  <th className="py-3 px-3 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Total Plot
                  </th>
                  <th className="py-3 px-3 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Affected Area
                  </th>
                  <th className="py-3 px-3 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Impact &amp; Severity
                  </th>
                  <th className="py-3 pl-3 text-right font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline dark:divide-dark-outline">
                {filteredAffectedParcels.map((parcel) => {
                  const sev = getSeverityBadge(parcel.impactSeverity);
                  return (
                    <tr
                      key={parcel.propertyId}
                      className="hover:bg-light-surface/70 dark:hover:bg-dark-surface/50 transition-colors"
                    >
                      <td className="py-3.5 pr-3 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-mono text-mono-sm font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            #{parcel.chainageIndex}
                          </span>
                          <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {Math.round(parcel.chainageMeters)} m
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-mono text-mono-sm font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            {parcel.surveyNumber}
                          </span>
                          <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {parcel.propertyType}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                        {parcel.owner?.fullName || 'Unassigned'}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex flex-col text-xs">
                          <span className="font-mono text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            {parcel.owner?.phone || '—'}
                          </span>
                          <span className="font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {parcel.owner?.email || '—'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {[parcel.village, parcel.taluka, parcel.district]
                          .filter(Boolean)
                          .join(', ')}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {parcel.totalParcelAreaGuntha} g
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex flex-col font-mono tabular-nums">
                          <span className="text-mono-sm font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
                            {parcel.affectedAreaGuntha} Guntha
                          </span>
                          <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {parcel.affectedAreaSqm.toLocaleString()} sq.m
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className="font-mono text-mono-sm font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            {parcel.affectedPercentage}%
                          </span>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-[11px] ${sev.cls}`}
                          >
                            {sev.label}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleLocateOnMap(parcel.propertyId)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-xs text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald transition"
                          >
                            <span className="material-symbols-outlined text-sm" aria-hidden="true">
                              my_location
                            </span>
                            <span>Locate on Map</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setNoticeParcel(parcel)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/35 font-label text-xs text-on-soft-sage dark:text-luminous-mint hover:opacity-90 transition"
                          >
                            <span className="material-symbols-outlined text-sm" aria-hidden="true">
                              print
                            </span>
                            <span>RFCTLARR Notice</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Printable RFCTLARR Act 2013 Acquisition Notice Modal */}
      {noticeParcel && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rfctlarr-notice-title"
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-forest-slate/70 backdrop-blur-sm overflow-y-auto"
          onClick={() => setNoticeParcel(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white text-[#0F292E] border border-gray-300 shadow-2xl p-6 sm:p-8 flex flex-col gap-5 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-gray-200 pb-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-[#1B6B4F] font-semibold">
                  GeoTrust Land Governance • RFCTLARR Act, 2013
                </p>
                <h3
                  id="rfctlarr-notice-title"
                  className="font-headline text-xl font-bold mt-1"
                >
                  Preliminary Right-of-Way Land Acquisition Notice
                </h3>
                <p className="text-xs text-gray-600 mt-0.5">
                  Ref: {roadCode || 'GT-ROW-DRAFT'} • Chainage #
                  {noticeParcel.chainageIndex} (
                  {Math.round(noticeParcel.chainageMeters)} m)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoticeParcel(null)}
                aria-label="Close notice"
                className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 hover:bg-gray-100 print:hidden"
              >
                &times;
              </button>
            </div>

            <div className="text-sm leading-relaxed space-y-3">
              <p>
                <strong>To Landowner:</strong>{' '}
                {noticeParcel.owner?.fullName || 'Registered Parcel Holder'}{' '}
                {noticeParcel.owner?.phone ? `(${noticeParcel.owner.phone})` : ''}{' '}
                {noticeParcel.owner?.email ? `• ${noticeParcel.owner.email}` : ''}
              </p>

              <p>
                Notice is hereby given under the preliminary corridor alignment
                survey for{' '}
                <strong>
                  {name || 'Proposed Public Infrastructure Road Corridor'}
                </strong>{' '}
                ({widthMeters} meters Right-of-Way width) that a portion of your
                registered land parcel falls within the proposed alignment:
              </p>

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-gray-50 border border-gray-200 p-4 text-xs font-mono">
                <div>
                  <span className="text-gray-500 block">Survey / Plot No.</span>
                  <strong className="text-sm">
                    {noticeParcel.surveyNumber}
                  </strong>
                </div>
                <div>
                  <span className="text-gray-500 block">Location</span>
                  <strong>
                    {[
                      noticeParcel.village,
                      noticeParcel.taluka,
                      noticeParcel.district,
                      noticeParcel.state,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </strong>
                </div>
                <div>
                  <span className="text-gray-500 block">Total Parcel Area</span>
                  <strong>
                    {noticeParcel.totalParcelAreaGuntha} Guntha (
                    {noticeParcel.totalParcelAreaSqm} sq.m)
                  </strong>
                </div>
                <div>
                  <span className="text-gray-500 block">
                    Affected RoW Slice ({noticeParcel.affectedPercentage}%)
                  </span>
                  <strong className="text-[#DC2626] text-sm">
                    {noticeParcel.affectedAreaGuntha} Guntha (
                    {noticeParcel.affectedAreaSqm} sq.m)
                  </strong>
                </div>
              </div>

              <p className="text-xs text-gray-700">
                Impact Classification:{' '}
                <strong>
                  {noticeParcel.impactSeverity.replace(/_/g, ' ')}
                </strong>
                . Landowners may verify the GIS boundary intersection on the
                GeoTrust Proposed Roads portal and submit objections or 7/12
                title documents within 30 days of notification under Section 11
                / Section 15 of the Right to Fair Compensation and Transparency
                in Land Acquisition, Rehabilitation and Resettlement Act, 2013.
              </p>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-gray-200 print:hidden">
              <span className="text-xs text-gray-500 font-mono">
                Generated {new Date().toLocaleDateString()}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNoticeParcel(null)}
                  className="px-4 py-2 rounded-full border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F292E] text-white text-xs font-semibold hover:opacity-95"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    print
                  </span>
                  <span>Print RFCTLARR Notice</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
