import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { propertyService } from '../services/propertyService';
import { acquisitionService } from '../services/acquisitionService';
import { useViewportParcels } from '../hooks/useViewportParcels';
import { FlyTarget } from '../components/map/MapLocationSearch';
import {
  AcquisitionAnalysisResult,
  AcquisitionCategory,
  AcquisitionClaim,
  AcquisitionParcelImpact,
  AcquisitionSelectionMode,
  GovernmentAcquisition,
  ImpactSeverity,
  NearbyBoundary,
  RoadWaypoint,
} from '../types';
import { KycBadge } from '../components/common/KycBadge';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { AcquisitionMap } from '../components/map/AcquisitionMap';

const PROJECT_CATEGORIES: { value: AcquisitionCategory; label: string }[] = [
  { value: 'GOVT_BUILDING', label: 'Govt Building / Office' },
  { value: 'ROAD_HIGHWAY', label: 'Road / Highway' },
  { value: 'METRO_RAILWAY', label: 'Metro / Railway' },
  { value: 'DAM_IRRIGATION', label: 'Dam / Canal / Irrigation' },
  { value: 'SCHOOL_HOSPITAL', label: 'School / Hospital' },
  { value: 'INDUSTRIAL_CORRIDOR', label: 'Industrial Corridor / MIDC' },
  { value: 'PUBLIC_UTILITY', label: 'Public Utility / Substation' },
];

const WIDTH_PRESETS = [
  { label: '9m Village', width: 9 },
  { label: '12m DP', width: 12 },
  { label: '18m MDR', width: 18 },
  { label: '30m State Hwy', width: 30 },
  { label: '60m NHAI', width: 60 },
];

function formatInr(val: number): string {
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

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
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export const AcquisitionPage: React.FC = () => {
  const { user } = useAuth();
  const { confirm } = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const isOfficer = user?.role === 'VERIFICATION_OFFICER';
  const isCitizen = user?.role === 'USER';

  const [citizenParcels, setCitizenParcels] = useState<NearbyBoundary[]>([]);
  const [fullPlotChoices, setFullPlotChoices] = useState<NearbyBoundary[]>([]);
  const [savedProjects, setSavedProjects] = useState<GovernmentAcquisition[]>(
    []
  );
  const [selectedProject, setSelectedProject] =
    useState<GovernmentAcquisition | null>(null);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [mapFlyTarget, setMapFlyTarget] = useState<FlyTarget | null>(null);

  // Admin Creation / Draft State
  const [projectName, setProjectName] = useState('');
  const [projectCode, setProjectCode] = useState('');
  const [projectCategory, setProjectCategory] =
    useState<AcquisitionCategory>('GOVT_BUILDING');
  const [selectionMode, setSelectionMode] =
    useState<AcquisitionSelectionMode>('POLYGON');
  const [acquisitionUiMode, setAcquisitionUiMode] = useState<
    'POLYGON' | 'CORRIDOR' | 'FULL_PLOT'
  >('POLYGON');
  const [targetPropertyId, setTargetPropertyId] = useState<string>('');
  const [widthMeters, setWidthMeters] = useState<number>(18);
  const [waypoints, setWaypoints] = useState<RoadWaypoint[]>([]);
  const [ratePerSqm, setRatePerSqm] = useState<number>(3500);
  const [multiplierFactor, setMultiplierFactor] = useState<number>(1.5);
  const [solatiumPercent, setSolatiumPercent] = useState<number>(100);

  // Officer Verification State
  const [verificationRemarks, setVerificationRemarks] = useState('');
  const [verifying, setVerifying] = useState(false);

  // Analysis & Feedback State
  const [analysis, setAnalysis] = useState<AcquisitionAnalysisResult | null>(
    null
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Table & Print Notice
  const [tableSearch, setTableSearch] = useState('');
  const [focusedParcelId, setFocusedParcelId] = useState<string | null>(null);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [noticeParcel, setNoticeParcel] =
    useState<AcquisitionParcelImpact | null>(null);

  // Acquisition Claims & Disbursal State
  const [claims, setClaims] = useState<AcquisitionClaim[]>([]);
  const [claimParcel, setClaimParcel] =
    useState<AcquisitionParcelImpact | null>(null);
  const [claimType, setClaimType] = useState<
    | 'BANK_KYC_AND_PAYOUT'
    | 'AREA_MEASUREMENT_OBJECTION'
    | 'STRUCTURE_WELL_BONUS'
    | 'RATE_REVISION_CLAIM'
  >('BANK_KYC_AND_PAYOUT');
  const [bankAccountMasked, setBankAccountMasked] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [claimRemarks, setClaimRemarks] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [resolvingClaimId, setResolvingClaimId] = useState<string | null>(null);
  const [claimResolutionMap, setClaimResolutionMap] = useState<
    Record<
      string,
      { bonusStructureInr: string; utrNumber: string; officerResolution: string }
    >
  >({});

  const analyzeReqRef = useRef(0);
  const mapRef = useRef<HTMLDivElement>(null);

  const viewportState = useViewportParcels<NearbyBoundary>({
    enabled: !isCitizen,
    minZoom: 13,
    debounceMs: 300,
    limit: 250,
    initialZoom: 8,
    fetchViewport: useCallback(async (bounds, signal: AbortSignal) => {
      const res = await propertyService.getNearbyBoundaries(
        undefined,
        bounds,
        signal
      );
      return res.success && Array.isArray(res.data) ? res.data : [];
    }, []),
    fetchRegionCounts: useCallback(async (signal: AbortSignal) => {
      const res = await propertyService.getRegionCounts(signal);
      return res.success && Array.isArray(res.data) ? res.data : [];
    }, []),
  });

  const loadProjectDetails = useCallback(async (id: string) => {
    setError(null);
    setAnalyzing(true);
    try {
      const res = await acquisitionService.getById(id);
      if (res.success && res.data) {
        const { acquisition, analysis: liveAnalysis } = res.data;
        setSelectedId(acquisition.id);
        setSelectedProject(acquisition);
        setProjectName(acquisition.projectName);
        setProjectCode(acquisition.projectCode || '');
        setProjectCategory(acquisition.projectCategory);
        setSelectionMode(acquisition.selectionMode);
        setWidthMeters(acquisition.widthMeters || 18);
        const pts = acquisition.geometryInput || [];
        setWaypoints(pts);
        setRatePerSqm(acquisition.ratePerSqm);
        setMultiplierFactor(acquisition.multiplierFactor);
        setSolatiumPercent(acquisition.solatiumPercent);
        setVerificationRemarks(acquisition.verificationRemarks || '');
        setAnalysis(liveAnalysis);
        if (pts.length > 0) {
          setMapFlyTarget({
            lat: pts[0].lat,
            lng: pts[0].lng,
            zoom: 15,
            nonce: Date.now(),
          });
        }
        try {
          const claimsRes = await acquisitionService.getClaims(id);
          if (claimsRes.success && Array.isArray(claimsRes.data)) {
            setClaims(claimsRes.data);
          } else {
            setClaims([]);
          }
        } catch {
          setClaims([]);
        }
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to load acquisition project.'
      );
    } finally {
      setAnalyzing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const tasks: [Promise<any>, Promise<any>] = [
      isCitizen
        ? propertyService.getProperties(1, 100).catch(() => null)
        : Promise.resolve(null),
      acquisitionService.getAll().catch(() => null),
    ];

    Promise.all(tasks)
      .then(([parcelsRes, acqRes]) => {
        if (!active) return;

        if (isCitizen && parcelsRes?.success && Array.isArray(parcelsRes.data)) {
          const ownBoundaries: NearbyBoundary[] = (parcelsRes.data as any[])
            .filter(
              (p) =>
                Array.isArray(p.boundary) &&
                p.boundary.length >= 3 &&
                p.deletionStatus !== 'APPROVED'
            )
            .map((p) => ({
              id: p.id,
              surveyNumber: p.surveyNumber,
              village: p.village,
              district: p.district,
              status: p.applications?.[0]?.status || 'REGISTERED',
              boundary: p.boundary,
            }));
          setCitizenParcels(ownBoundaries);
        }

        if (acqRes?.success && Array.isArray(acqRes.data)) {
          const list = acqRes.data;
          setSavedProjects(list);
          if (list.length > 0 && !isAdmin) {
            loadProjectDetails(list[0].id);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin, isCitizen, loadProjectDetails]);

  const runLiveAnalysis = useCallback(
    async (
      mode: AcquisitionSelectionMode,
      pts: RoadWaypoint[],
      width: number,
      rate: number,
      mult: number,
      solatium: number
    ) => {
      const minPts = mode === 'POLYGON' ? 3 : 2;
      if (!isAdmin || pts.length < minPts) {
        if (pts.length < minPts) setAnalysis(null);
        return;
      }

      const reqId = ++analyzeReqRef.current;
      setAnalyzing(true);
      setError(null);
      try {
        const res = await acquisitionService.analyze({
          selectionMode: mode,
          geometryInput: pts,
          widthMeters: mode === 'CORRIDOR' ? width : null,
          ratePerSqm: rate,
          multiplierFactor: mult,
          solatiumPercent: solatium,
        });
        if (reqId === analyzeReqRef.current && res.success) {
          setAnalysis(res.data);
        }
      } catch (err: any) {
        if (reqId === analyzeReqRef.current) {
          setError(
            err.response?.data?.message || 'Acquisition spatial analysis failed.'
          );
        }
      } finally {
        if (reqId === analyzeReqRef.current) {
          setAnalyzing(false);
        }
      }
    },
    [isAdmin]
  );

  const handleResetProject = () => {
    setSelectedId('');
    setSelectedProject(null);
    setProjectName('');
    setProjectCode('');
    setProjectCategory('GOVT_BUILDING');
    setSelectionMode('POLYGON');
    setAcquisitionUiMode('POLYGON');
    setTargetPropertyId('');
    setWidthMeters(18);
    setWaypoints([]);
    setRatePerSqm(3500);
    setMultiplierFactor(1.5);
    setSolatiumPercent(100);
    setVerificationRemarks('');
    setAnalysis(null);
    setClaims([]);
    setError(null);
    setBanner(null);
  };

  const handleAddPoint = useCallback(
    (pt: RoadWaypoint) => {
      if (!isAdmin) return;
      setSelectedId('');
      setSelectedProject(null);
      setWaypoints((prev) => [...prev, pt]);
    },
    [isAdmin]
  );

  const handleUpdatePoint = useCallback(
    (index: number, pt: RoadWaypoint) => {
      if (!isAdmin) return;
      setSelectedId('');
      setSelectedProject(null);
      setWaypoints((prev) => prev.map((w, i) => (i === index ? pt : w)));
    },
    [isAdmin]
  );

  const handleCreateAcquisition = async () => {
    if (!isAdmin) return;
    setError(null);
    setBanner(null);

    if (projectName.trim().length < 3) {
      setError('Please enter a Project Name (at least 3 characters).');
      return;
    }
    const minPts = selectionMode === 'POLYGON' ? 3 : 2;
    if (waypoints.length < minPts) {
      setError(
        selectionMode === 'POLYGON'
          ? 'Polygon mode requires at least 3 corner points on the map.'
          : 'Corridor mode requires at least 2 centerline waypoints on the map.'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await acquisitionService.create({
        projectName: projectName.trim(),
        projectCode: projectCode.trim() || undefined,
        projectCategory,
        selectionMode,
        geometryInput: waypoints,
        widthMeters: selectionMode === 'CORRIDOR' ? widthMeters : null,
        targetPropertyId:
          acquisitionUiMode === 'FULL_PLOT' && targetPropertyId
            ? targetPropertyId
            : undefined,
        ratePerSqm,
        multiplierFactor,
        solatiumPercent,
      });

      if (res.success && res.data) {
        const { acquisition, analysis: savedAnalysis } = res.data;
        setSelectedId(acquisition.id);
        setSelectedProject(acquisition);
        setAnalysis(savedAnalysis);
        setSavedProjects((prev) => [
          { ...acquisition, summary: savedAnalysis.summary },
          ...prev,
        ]);
        setBanner(
          `Created "${acquisition.projectName}" (PROPOSED) and queued it for Verification Officer spatial review.`
        );
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to create acquisition project.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleOfficerVerify = async (
    status: 'OFFICER_VERIFIED' | 'DISCREPANCY_FLAGGED'
  ) => {
    if (!selectedId) return;
    if (status === 'DISCREPANCY_FLAGGED' && !verificationRemarks.trim()) {
      setError(
        'Please enter verification remarks explaining the boundary discrepancy.'
      );
      return;
    }

    setVerifying(true);
    setError(null);
    setBanner(null);
    try {
      const res = await acquisitionService.verify(selectedId, {
        status,
        verificationRemarks: verificationRemarks.trim() || undefined,
      });
      if (res.success && res.data) {
        setSelectedProject(res.data);
        setSavedProjects((prev) =>
          prev.map((p) => (p.id === selectedId ? { ...p, ...res.data } : p))
        );
        setBanner(
          status === 'OFFICER_VERIFIED'
            ? `"${res.data.projectName}" marked as OFFICER VERIFIED. Admin can now publish the final compensation award.`
            : `Boundary discrepancy flagged on "${res.data.projectName}". Admin has been notified.`
        );
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to record verification verdict.'
      );
    } finally {
      setVerifying(false);
    }
  };

  const handlePublishAward = async () => {
    if (!isAdmin || !selectedId) return;
    setPublishing(true);
    setError(null);
    setBanner(null);
    try {
      const res = await acquisitionService.publish(selectedId);
      if (res.success && res.data) {
        const { acquisition, analysis: publishedAnalysis } = res.data;
        setSelectedProject(acquisition);
        setAnalysis(publishedAnalysis);
        setSavedProjects((prev) =>
          prev.map((p) =>
            p.id === selectedId
              ? { ...p, ...acquisition, summary: publishedAnalysis.summary }
              : p
          )
        );
        setBanner(
          `Final award published for "${acquisition.projectName}"! ${publishedAnalysis.summary.affectedCount} affected landowner(s) notified with ₹ compensation.`
        );
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to publish compensation award.'
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleDelete = async () => {
    if (!isAdmin || !selectedId) return;
    const confirmed = await confirm({
      title: 'Delete Government Acquisition',
      message: `Delete acquisition project "${projectName}"? This cannot be undone.`,
      confirmLabel: 'Delete Project',
      danger: true,
    });
    if (!confirmed) return;
    setDeleting(true);
    try {
      const res = await acquisitionService.remove(selectedId);
      if (res.success) {
        setSavedProjects((prev) => prev.filter((p) => p.id !== selectedId));
        handleResetProject();
        setBanner('Acquisition project deleted.');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  const affectedParcels = analysis?.affectedParcels || [];

  const myAffectedParcels = useMemo(() => {
    if (!user?.id) return [];
    return affectedParcels.filter((p) => p.owner?.id === user.id);
  }, [affectedParcels, user?.id]);

  const mapAffectedParcels = useMemo(
    () => (isCitizen ? myAffectedParcels : affectedParcels),
    [isCitizen, myAffectedParcels, affectedParcels]
  );

  const filteredParcels = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return affectedParcels;
    return affectedParcels.filter((p) =>
      [
        p.surveyNumber,
        p.owner?.fullName,
        p.owner?.email,
        p.owner?.phone,
        p.village,
        p.district,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [affectedParcels, tableSearch]);

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !claimParcel) return;
    setSubmittingClaim(true);
    setError(null);
    try {
      const isBankPayout = claimType === 'BANK_KYC_AND_PAYOUT';
      const res = await acquisitionService.submitClaim(selectedProject.id, {
        propertyId: claimParcel.propertyId,
        claimType,
        bankAccountMasked: isBankPayout
          ? bankAccountMasked.trim() || undefined
          : undefined,
        ifscCode: isBankPayout
          ? ifscCode.trim().toUpperCase() || undefined
          : undefined,
        remarks: claimRemarks.trim() || undefined,
      });
      if (res.success && res.data) {
        setClaims((prev) => [res.data!, ...prev]);
        setClaimParcel(null);
        setBankAccountMasked('');
        setIfscCode('');
        setClaimRemarks('');
        setBanner(
          `Compensation claim submitted for Survey ${claimParcel.surveyNumber}.`
        );
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to submit acquisition claim.'
      );
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleResolveClaim = async (
    claimId: string,
    payoutStatus:
      | 'APPROVED_FOR_PAYOUT'
      | 'DISBURSED_UTR'
      | 'DISPUTED'
  ) => {
    setResolvingClaimId(claimId);
    setError(null);
    const draft = claimResolutionMap[claimId] || {
      bonusStructureInr: '0',
      utrNumber: '',
      officerResolution: '',
    };
    try {
      const res = await acquisitionService.resolveClaim(claimId, {
        payoutStatus,
        bonusStructureInr: Number(draft.bonusStructureInr) || 0,
        utrNumber: draft.utrNumber.trim() || undefined,
        officerResolution: draft.officerResolution.trim() || undefined,
      });
      if (res.success && res.data) {
        setClaims((prev) =>
          prev.map((c) => (c.id === claimId ? res.data! : c))
        );
        setBanner(
          `Claim status updated to ${payoutStatus.replace(/_/g, ' ')}.`
        );
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to update claim payout status.'
      );
    } finally {
      setResolvingClaimId(null);
    }
  };

  const handleLocateOnMap = (propertyId: string) => {
    setFocusedParcelId(propertyId);
    setFocusTrigger((n) => n + 1);
    mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleDownloadCsv = () => {
    if (affectedParcels.length === 0) return;
    const headers = [
      'Seq #',
      'Survey No.',
      'Owner Name',
      'KYC Verified',
      'Phone',
      'Email',
      'Village',
      'District',
      'Total Plot (Guntha)',
      'Affected Area (Sq.m)',
      'Affected Area (Guntha)',
      'Impact %',
      'Rate (INR/Sq.m)',
      'Multiplier',
      'Solatium %',
      'Base Compensation (INR)',
      'Total RFCTLARR Compensation (INR)',
      'Severity',
    ];
    const rows = affectedParcels.map((p) => [
      p.sequenceIndex,
      p.surveyNumber,
      p.owner?.fullName || 'Unassigned',
      p.owner?.isKycVerified ? 'Yes' : 'No',
      p.owner?.phone || '',
      p.owner?.email || '',
      p.village || '',
      p.district,
      p.totalParcelAreaGuntha,
      p.affectedAreaSqm,
      p.affectedAreaGuntha,
      p.affectedPercentage,
      p.ratePerSqm,
      p.multiplierFactor,
      p.solatiumPercent,
      p.baseCompensationInr,
      p.totalCompensationInr,
      p.impactSeverity,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map(escapeCsvCell).join(','))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(projectName || 'govt-acquisition')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}-compensation.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <div className="inline-flex w-fit items-center gap-2 px-3 py-1 rounded-full bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/30 font-label text-label-sm text-on-soft-sage dark:text-luminous-mint">
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              account_balance
            </span>
            <span>
              {isCitizen
                ? 'Public Transparency & Landowner Compensation Portal'
                : isOfficer
                ? 'Verification Officer Spatial Audit & Field Check'
                : 'Admin Government Land Acquisition & Compensation Engine'}
            </span>
          </div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            {isCitizen
              ? 'Government Acquisitions & My Compensation'
              : isOfficer
              ? 'Verify Government Land Acquisitions'
              : 'Government Land Acquisition & Compensation'}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {isCitizen
              ? 'Inspect active government infrastructure projects and verify whether any of your registered parcels qualify for RFCTLARR compensation.'
              : isOfficer
              ? 'Inspect Admin-proposed acquisition polygons, verify intersecting land slices, and approve or flag boundary discrepancies.'
              : 'Draw acquisition zones, set ₹/sq.m RFCTLARR rates, submit for Officer verification, and publish final compensation awards.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Select government acquisition project"
            value={selectedId}
            onChange={(e) => {
              const id = e.target.value;
              if (!id) {
                if (isAdmin) handleResetProject();
                return;
              }
              loadProjectDetails(id);
            }}
            className="min-w-[270px] px-4 py-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
          >
            <option value="">
              {isAdmin
                ? `-- Saved Projects (${savedProjects.length}) --`
                : savedProjects.length > 0
                ? `-- Select Government Project (${savedProjects.length}) --`
                : 'No government projects published yet'}
            </option>
            {savedProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.projectName} [{p.status.replace(/_/g, ' ')}]
              </option>
            ))}
          </select>

          {isAdmin && (
            <button
              type="button"
              onClick={handleResetProject}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-label-sm shadow-sm hover:opacity-95"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                add
              </span>
              <span>New Project</span>
            </button>
          )}
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/35 px-gutter-md py-3 text-on-soft-coral dark:text-soft-coral font-body text-body-sm flex items-center justify-between"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-bold px-1">
            &times;
          </button>
        </div>
      )}

      {banner && (
        <div
          role="status"
          className="rounded-xl bg-soft-sage/80 dark:bg-luminous-mint/15 border border-mint-emerald/40 px-gutter-md py-3 text-on-soft-sage dark:text-luminous-mint font-body text-body-sm flex items-center justify-between"
        >
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-bold px-1">
            &times;
          </button>
        </div>
      )}

      {/* CITIZEN VIEW: Personal Property Impact Banner */}
      {isCitizen && selectedProject && (
        <section aria-label="Personal property impact status">
          {myAffectedParcels.length === 0 ? (
            <div className="rounded-xl bg-soft-sage/70 dark:bg-luminous-mint/10 border border-mint-emerald/40 p-gutter-md flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="material-symbols-outlined text-title-lg text-deep-emerald dark:text-luminous-mint"
                  aria-hidden="true"
                >
                  verified_user
                </span>
                <div>
                  <p className="font-headline text-title-md text-on-soft-sage dark:text-luminous-mint">
                    Your registered properties are not affected by this project
                  </p>
                  <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {selectedProject.projectName} • Status:{' '}
                    {selectedProject.status.replace(/_/g, ' ')}
                  </p>
                </div>
              </div>
              <StatusBadge status={selectedProject.status} />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {myAffectedParcels.map((parcel) => {
                const settledClaim = claims.find(
                  (c) =>
                    c.propertyId === parcel.propertyId &&
                    [
                      'APPROVED_FOR_PAYOUT',
                      'DISBURSED_UTR',
                      'APPROVED_FOR_DISBURSAL',
                      'DISBURSED',
                    ].includes(c.payoutStatus)
                );

                if (settledClaim) {
                  return (
                    <div
                      key={parcel.propertyId}
                      role="status"
                      className="rounded-xl bg-soft-sage/75 dark:bg-luminous-mint/10 border border-mint-emerald/45 p-gutter-lg flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className="material-symbols-outlined text-deep-emerald dark:text-luminous-mint text-title-lg mt-0.5"
                          aria-hidden="true"
                        >
                          check_circle
                        </span>
                        <div>
                          <h2 className="font-headline text-title-md text-on-soft-sage dark:text-luminous-mint">
                            Payout Settled for Survey {parcel.surveyNumber}
                          </h2>
                          <p className="font-body text-xs text-light-on-surface dark:text-dark-on-surface mt-0.5">
                            Officer approved disbursal ({settledClaim.payoutStatus.replace(/_/g, ' ')})
                            {settledClaim.utrNumber ? ` • UTR: ${settledClaim.utrNumber}` : ''}.
                            Active acquisition warning dismissed.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={settledClaim.payoutStatus} />
                        <button
                          type="button"
                          onClick={() => setNoticeParcel(parcel)}
                          className="px-3.5 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface border border-light-outline-variant font-label text-xs"
                        >
                          View Award Receipt
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                <div
                  key={parcel.propertyId}
                  role="alert"
                  className="rounded-xl bg-warm-sand/75 dark:bg-warm-gold/10 border-2 border-[#EF4444]/60 p-gutter-lg flex flex-col gap-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <span
                        className="material-symbols-outlined text-[#DC2626] dark:text-[#FCA5A5] text-title-lg mt-0.5"
                        aria-hidden="true"
                      >
                        warning
                      </span>
                      <div>
                        <h2 className="font-headline text-title-lg text-[#991B1B] dark:text-[#FECACA]">
                          Compensation Alert: Your Parcel {parcel.surveyNumber} is Affected
                        </h2>
                        <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                          Project: <strong>{selectedProject.projectName}</strong> (
                          {selectedProject.projectCategory.replace(/_/g, ' ')})
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={selectedProject.status} />
                      <StatusBadge
                        status={
                          parcel.encumbranceStatus || 'GOVT_ACQUISITION_FREEZE'
                        }
                      />
                      <button
                        type="button"
                        onClick={() => handleLocateOnMap(parcel.propertyId)}
                        className="px-3.5 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface border border-light-outline-variant font-label text-xs"
                      >
                        Zoom on Map
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setClaimType('BANK_KYC_AND_PAYOUT');
                          setClaimParcel(parcel);
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold"
                      >
                        File Claim / Bank Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setNoticeParcel(parcel)}
                        className="px-3.5 py-1.5 rounded-full bg-[#EF4444] text-white font-label text-xs font-semibold"
                      >
                        Print Compensation Notice
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                    <div className="rounded-lg bg-light-surface-container/85 dark:bg-dark-surface/80 p-3 border border-light-outline">
                      <span className="text-light-on-surface-variant block">
                        Affected Area
                      </span>
                      <strong className="text-sm text-[#DC2626] dark:text-[#FCA5A5]">
                        {parcel.affectedAreaSqm.toLocaleString('en-IN')} sq.m
                      </strong>
                      <span className="block text-[11px] text-light-on-surface-variant">
                        {parcel.affectedAreaGuntha} Guntha ({parcel.affectedPercentage}%)
                      </span>
                    </div>
                    <div className="rounded-lg bg-light-surface-container/85 dark:bg-dark-surface/80 p-3 border border-light-outline">
                      <span className="text-light-on-surface-variant block">
                        Govt Rate
                      </span>
                      <strong className="text-sm">
                        ₹{parcel.ratePerSqm.toLocaleString('en-IN')} / sq.m
                      </strong>
                      <span className="block text-[11px] text-light-on-surface-variant">
                        Base: {formatInr(parcel.baseCompensationInr)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-light-surface-container/85 dark:bg-dark-surface/80 p-3 border border-light-outline">
                      <span className="text-light-on-surface-variant block">
                        Multiplier &amp; Solatium
                      </span>
                      <strong className="text-sm">
                        {parcel.multiplierFactor}x + {parcel.solatiumPercent}%
                      </strong>
                      <span className="block text-[11px] text-light-on-surface-variant">
                        RFCTLARR Act 2013
                      </span>
                    </div>
                    <div className="rounded-lg bg-forest-slate text-white p-3">
                      <span className="text-luminous-mint block">
                        Total Compensation
                      </span>
                      <strong className="text-base">
                        {formatInr(parcel.totalCompensationInr)}
                      </strong>
                      <span className="block text-[11px] text-white/75">
                        {selectedProject.status === 'AWARD_PUBLISHED'
                          ? 'Award Published'
                          : 'Pending Final Award'}
                      </span>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* MAIN WORKSPACE */}
      {isCitizen ? (
        /* CITIZEN READ-ONLY MAP SECTION */
        <div
          ref={mapRef}
          className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                {selectedProject
                  ? `${selectedProject.projectName} — Public Satellite Boundary`
                  : 'Select a Government Project Above'}
              </h2>
              {selectedProject && <StatusBadge status={selectedProject.status} />}
            </div>
            <span className="font-mono text-xs text-light-on-surface-variant">
              Read-Only Citizen View • Showing Your Parcels Only
            </span>
          </div>

          {loading ? (
            <div className="h-[520px] rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline flex flex-col items-center justify-center gap-3 animate-pulse">
              <LoadingSpinner message="Loading satellite map & parcel polygons..." />
            </div>
          ) : (
            <AcquisitionMap
              selectionMode={selectionMode}
              waypoints={waypoints}
              widthMeters={widthMeters}
              acquisitionPolygon={analysis?.acquisitionPolygon || null}
              nearbyParcels={citizenParcels}
              minParcelZoom={1}
              externalFlyTarget={mapFlyTarget}
              affectedParcels={mapAffectedParcels}
              canEdit={false}
              focusedParcelId={focusedParcelId}
              focusTrigger={focusTrigger}
              height="520px"
            />
          )}
        </div>
      ) : (
        /* ADMIN OR OFFICER SPLIT WORKSPACE */
        <section className="grid grid-cols-1 xl:grid-cols-[380px_1fr] gap-gutter-lg items-start">
          {/* LEFT PANEL: ADMIN SETUP OR OFFICER VERIFICATION */}
          {isAdmin ? (
            <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline dark:border-dark-outline">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Project &amp; Compensation Setup
                </h2>
                {selectedId && (
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="px-2.5 py-1 rounded-full bg-soft-coral/60 dark:bg-soft-coral/15 text-on-soft-coral dark:text-soft-coral font-label text-xs"
                  >
                    {deleting ? 'Deleting...' : 'Delete'}
                  </button>
                )}
              </div>

              {selectedProject && (
                <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline p-3 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-xs text-light-on-surface-variant">
                      Workflow Status
                    </span>
                    <StatusBadge status={selectedProject.status} />
                  </div>
                  {selectedProject.verifiedBy && (
                    <span className="font-mono text-[11px] text-light-on-surface-variant">
                      Reviewed by Officer {selectedProject.verifiedBy.fullName}
                    </span>
                  )}
                  {selectedProject.verificationRemarks && (
                    <p className="text-xs text-light-on-surface dark:text-dark-on-surface">
                      <strong>Officer Remarks:</strong>{' '}
                      {selectedProject.verificationRemarks}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Government Project Name *
                </label>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => {
                    setSelectedId('');
                    setSelectedProject(null);
                    setProjectName(e.target.value);
                  }}
                  placeholder="e.g., Pune Metro Line-3 Depot / NH-65"
                  className="w-full px-3.5 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Project Code
                  </label>
                  <input
                    type="text"
                    value={projectCode}
                    onChange={(e) => {
                      setSelectedId('');
                      setSelectedProject(null);
                      setProjectCode(e.target.value);
                    }}
                    placeholder="GOV-2026-01"
                    className="w-full px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-mono-sm"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Category
                  </label>
                  <select
                    value={projectCategory}
                    onChange={(e) => {
                      setSelectedId('');
                      setSelectedProject(null);
                      setProjectCategory(e.target.value as AcquisitionCategory);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-body text-xs"
                  >
                    {PROJECT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Acquisition Mode
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId('');
                      setSelectedProject(null);
                      setAcquisitionUiMode('POLYGON');
                      setTargetPropertyId('');
                      setSelectionMode('POLYGON');
                      setWaypoints([]);
                      setAnalysis(null);
                    }}
                    className={`py-1.5 px-2 rounded-full font-label text-[11px] ${
                      acquisitionUiMode === 'POLYGON'
                        ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint'
                        : 'text-light-on-surface-variant'
                    }`}
                  >
                    Draw Polygon
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId('');
                      setSelectedProject(null);
                      setAcquisitionUiMode('CORRIDOR');
                      setTargetPropertyId('');
                      setSelectionMode('CORRIDOR');
                      setWaypoints([]);
                      setAnalysis(null);
                    }}
                    className={`py-1.5 px-2 rounded-full font-label text-[11px] ${
                      acquisitionUiMode === 'CORRIDOR'
                        ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint'
                        : 'text-light-on-surface-variant'
                    }`}
                  >
                    Corridor
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId('');
                      setSelectedProject(null);
                      setAcquisitionUiMode('FULL_PLOT');
                      setSelectionMode('POLYGON');
                      setWaypoints([]);
                      setAnalysis(null);
                      if (fullPlotChoices.length === 0) {
                        propertyService
                          .getNearbyBoundaries()
                          .then((r) => {
                            if (r.success && Array.isArray(r.data)) {
                              setFullPlotChoices(r.data);
                            }
                          })
                          .catch(() => {});
                      }
                    }}
                    className={`py-1.5 px-2 rounded-full font-label text-[11px] ${
                      acquisitionUiMode === 'FULL_PLOT'
                        ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint'
                        : 'text-light-on-surface-variant'
                    }`}
                  >
                    Acquire Full Plot
                  </button>
                </div>
              </div>

              {acquisitionUiMode === 'FULL_PLOT' && (
                <div className="flex flex-col gap-1.5 p-3 rounded-lg bg-soft-sage/35 dark:bg-luminous-mint/5 border border-mint-emerald/35">
                  <label className="font-label text-xs text-deep-emerald dark:text-luminous-mint font-semibold">
                    Select Plot for 100% Full Acquisition
                  </label>
                  <select
                    value={targetPropertyId}
                    onChange={(e) => {
                      const propId = e.target.value;
                      setTargetPropertyId(propId);
                      const pool =
                        fullPlotChoices.length > 0
                          ? fullPlotChoices
                          : viewportState.parcels.map((p) => p.item);
                      const chosen = pool.find((p) => p.id === propId);
                      if (chosen && chosen.boundary.length >= 3) {
                        setSelectionMode('POLYGON');
                        const pts = chosen.boundary.map(([lat, lng]) => ({
                          lat,
                          lng,
                        }));
                        setWaypoints(pts);
                        setMapFlyTarget({
                          lat: pts[0].lat,
                          lng: pts[0].lng,
                          zoom: 16,
                          nonce: Date.now(),
                        });
                        setAnalysis(null);
                      } else {
                        setWaypoints([]);
                        setAnalysis(null);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-xs font-mono"
                  >
                    <option value="">-- Choose Parcel Boundary (100% Plot) --</option>
                    {(fullPlotChoices.length > 0
                      ? fullPlotChoices
                      : viewportState.parcels.map((p) => p.item)
                    )
                      .filter((p) => p.boundary.length >= 3)
                      .sort((a, b) =>
                        a.status === 'APPROVED' && b.status !== 'APPROVED' ? -1 : 1
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          Survey {p.surveyNumber} • {p.village ? `${p.village}, ` : ''}
                          {p.district} [{p.status}]
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {selectionMode === 'CORRIDOR' && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-label text-label-sm text-light-on-surface-variant">
                      Corridor Width (m)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={200}
                      step={0.5}
                      value={widthMeters}
                      onChange={(e) => {
                        setSelectedId('');
                        setSelectedProject(null);
                        setWidthMeters(parseFloat(e.target.value) || 18);
                      }}
                      className="w-24 px-2.5 py-1 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs text-right tabular-nums"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {WIDTH_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setSelectedId('');
                          setSelectedProject(null);
                          setWidthMeters(p.width);
                        }}
                        className={`px-2.5 py-1 rounded-full font-label text-[11px] ${
                          widthMeters === p.width
                            ? 'bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald'
                            : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-light-on-surface-variant'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline p-3 flex flex-col gap-2.5">
                <span className="font-label text-xs font-semibold text-deep-emerald dark:text-luminous-mint uppercase tracking-wider">
                  RFCTLARR 2013 Compensation Formula
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="font-label text-[11px] text-light-on-surface-variant block">
                      Rate (₹/sq.m)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={ratePerSqm}
                      onChange={(e) => {
                        setSelectedId('');
                        setSelectedProject(null);
                        setRatePerSqm(
                          Math.max(0, parseFloat(e.target.value) || 0)
                        );
                      }}
                      className="w-full mt-1 px-2 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="font-label text-[11px] text-light-on-surface-variant block">
                      Multiplier (x)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={3}
                      step={0.1}
                      value={multiplierFactor}
                      onChange={(e) => {
                        setSelectedId('');
                        setSelectedProject(null);
                        setMultiplierFactor(
                          Math.min(
                            3,
                            Math.max(1, parseFloat(e.target.value) || 1)
                          )
                        );
                      }}
                      className="w-full mt-1 px-2 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="font-label text-[11px] text-light-on-surface-variant block">
                      Solatium (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      step={5}
                      value={solatiumPercent}
                      onChange={(e) => {
                        setSelectedId('');
                        setSelectedProject(null);
                        setSolatiumPercent(
                          Math.min(
                            200,
                            Math.max(0, parseFloat(e.target.value) || 0)
                          )
                        );
                      }}
                      className="w-full mt-1 px-2 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant font-mono text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs px-1">
                <span className="text-light-on-surface-variant">
                  {selectionMode === 'POLYGON'
                    ? 'Click 3+ corners on map'
                    : 'Click 2+ centerline points'}
                </span>
                <span className="font-mono font-semibold text-deep-emerald dark:text-luminous-mint tabular-nums">
                  {waypoints.length} pts {analyzing ? '• Analyzing...' : ''}
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={waypoints.length === 0}
                  onClick={() => {
                    setSelectedId('');
                    setSelectedProject(null);
                    setWaypoints((p) => p.slice(0, -1));
                  }}
                  className="flex-1 py-1.5 rounded-full border border-light-outline-variant font-label text-xs disabled:opacity-40"
                >
                  Undo Point
                </button>
                <button
                  type="button"
                  disabled={waypoints.length === 0}
                  onClick={() => {
                    setSelectedId('');
                    setSelectedProject(null);
                    setWaypoints([]);
                    setAnalysis(null);
                  }}
                  className="flex-1 py-1.5 rounded-full border border-on-soft-coral/35 text-on-soft-coral font-label text-xs disabled:opacity-40"
                >
                  Clear Zone
                </button>
              </div>

              <button
                type="button"
                disabled={
                  analyzing ||
                  waypoints.length < (selectionMode === 'POLYGON' ? 3 : 2)
                }
                onClick={() =>
                  runLiveAnalysis(
                    selectionMode,
                    waypoints,
                    widthMeters,
                    ratePerSqm,
                    multiplierFactor,
                    solatiumPercent
                  )
                }
                className="w-full py-2 rounded-full bg-forest-slate text-white font-label text-xs disabled:opacity-45"
              >
                {analyzing ? 'Analyzing...' : 'Analyze Alignment'}
              </button>

              {!selectedId ? (
                <button
                  type="button"
                  disabled={
                    saving ||
                    waypoints.length < (selectionMode === 'POLYGON' ? 3 : 2)
                  }
                  onClick={handleCreateAcquisition}
                  className="w-full py-2.5 px-4 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm disabled:opacity-45"
                >
                  {saving
                    ? 'Creating Project...'
                    : 'Create Acquisition Project (Queue for Officer)'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    publishing ||
                    selectedProject?.status !== 'OFFICER_VERIFIED'
                  }
                  onClick={handlePublishAward}
                  className="w-full py-2.5 px-4 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm disabled:opacity-45"
                >
                  {publishing
                    ? 'Publishing Award...'
                    : selectedProject?.status === 'AWARD_PUBLISHED'
                    ? 'Award Already Published'
                    : selectedProject?.status === 'OFFICER_VERIFIED'
                    ? 'Publish Award & Notify Owners'
                    : 'Awaiting Officer Verification to Publish'}
                </button>
              )}
            </div>
          ) : (
            /* OFFICER ACQUISITION VERIFICATION PANEL */
            <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline dark:border-dark-outline">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Officer Acquisition Verification
                </h2>
                {selectedProject && <StatusBadge status={selectedProject.status} />}
              </div>

              {!selectedProject ? (
                <p className="font-body text-body-sm text-light-on-surface-variant py-6 text-center">
                  Select an Admin-proposed acquisition project from the dropdown above to inspect boundaries and submit a verification verdict.
                </p>
              ) : (
                <>
                  <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline p-3 flex flex-col gap-2 text-xs">
                    <div>
                      <span className="text-light-on-surface-variant block">
                        Project Name
                      </span>
                      <strong className="text-sm text-light-on-surface dark:text-dark-on-surface">
                        {selectedProject.projectName}
                      </strong>
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono">
                      <div>
                        <span className="text-light-on-surface-variant block">
                          Category
                        </span>
                        <strong>
                          {selectedProject.projectCategory.replace(/_/g, ' ')}
                        </strong>
                      </div>
                      <div>
                        <span className="text-light-on-surface-variant block">
                          Mode
                        </span>
                        <strong>
                          {selectedProject.selectionMode}
                          {selectedProject.widthMeters
                            ? ` (${selectedProject.widthMeters}m)`
                            : ''}
                        </strong>
                      </div>
                      <div>
                        <span className="text-light-on-surface-variant block">
                          Rate / Sq.m
                        </span>
                        <strong>
                          ₹{selectedProject.ratePerSqm.toLocaleString('en-IN')}
                        </strong>
                      </div>
                      <div>
                        <span className="text-light-on-surface-variant block">
                          Multiplier + Solatium
                        </span>
                        <strong>
                          {selectedProject.multiplierFactor}x +{' '}
                          {selectedProject.solatiumPercent}%
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-label text-label-sm text-light-on-surface-variant">
                      Field &amp; GIS Verification Remarks
                    </label>
                    <textarea
                      rows={4}
                      disabled={selectedProject.status === 'AWARD_PUBLISHED'}
                      value={verificationRemarks}
                      onChange={(e) => setVerificationRemarks(e.target.value)}
                      placeholder="Confirm parcel boundary alignment, survey match, or describe any discrepancy..."
                      className="w-full px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-body text-body-sm disabled:opacity-60"
                    />
                  </div>

                  {selectedProject.status === 'AWARD_PUBLISHED' ? (
                    <div className="rounded-lg bg-soft-sage/60 dark:bg-luminous-mint/10 border border-mint-emerald/35 p-3 text-xs text-on-soft-sage dark:text-luminous-mint font-medium">
                      Final compensation award has been published by Admin.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 pt-1">
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() => handleOfficerVerify('OFFICER_VERIFIED')}
                        className="w-full py-2.5 px-4 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm disabled:opacity-50"
                      >
                        {verifying
                          ? 'Submitting...'
                          : 'Approve & Mark Officer Verified'}
                      </button>
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() =>
                          handleOfficerVerify('DISCREPANCY_FLAGGED')
                        }
                        className="w-full py-2.5 px-4 rounded-full bg-soft-coral/70 dark:bg-soft-coral/20 border border-on-soft-coral/35 text-on-soft-coral dark:text-soft-coral font-label text-xs font-semibold disabled:opacity-50"
                      >
                        Flag Boundary Discrepancy
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* RIGHT SATELLITE MAP */}
          <div
            ref={mapRef}
            className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Satellite Acquisition &amp; Parcel Intersection Map
              </h2>
              <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                {viewportState.isZoomedOut
                  ? `${viewportState.regionCounts.reduce((s, r) => s + r.count, 0)} Registered Plots (Zoom >= 13)`
                  : `${viewportState.parcels.length} Parcels in View`}{' '}
                • {isAdmin ? 'Interactive Draw' : 'Read-Only Inspection'}
              </span>
            </div>

            {loading ? (
              <div className="h-[540px] rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline flex flex-col items-center justify-center gap-3 animate-pulse">
                <LoadingSpinner message="Loading satellite map & parcel polygons..." />
              </div>
            ) : (
              <AcquisitionMap
                selectionMode={selectionMode}
                waypoints={waypoints}
                widthMeters={widthMeters}
                acquisitionPolygon={analysis?.acquisitionPolygon || null}
                nearbyParcels={[]}
                viewportParcels={viewportState.parcels}
                regionCounts={viewportState.regionCounts}
                currentZoom={viewportState.zoom}
                visibleBounds={viewportState.visibleBounds}
                loadingParcels={viewportState.loading}
                onViewportChange={viewportState.handleViewportChange}
                externalFlyTarget={mapFlyTarget}
                affectedParcels={mapAffectedParcels}
                canEdit={isAdmin}
                focusedParcelId={focusedParcelId}
                focusTrigger={focusTrigger}
                onAddPoint={handleAddPoint}
                onUpdatePoint={handleUpdatePoint}
                onUndoPoint={() => {
                  setSelectedId('');
                  setSelectedProject(null);
                  setWaypoints((p) => p.slice(0, -1));
                }}
              />
            )}
          </div>
        </section>
      )}

      {/* 4 KPI SUMMARY CARDS (ADMIN & OFFICER) */}
      {!isCitizen && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg">
          <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Acquisition Footprint
            </span>
            <p className="font-display text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums mt-1">
              {analysis
                ? `${analysis.totalAreaSqm.toLocaleString('en-IN')} sq.m`
                : '0 sq.m'}
            </p>
            <span className="font-mono text-xs text-light-on-surface-variant">
              {analysis
                ? `${analysis.totalAreaGuntha} Guntha (${analysis.totalAreaAcres} Ac)`
                : '0 Guntha'}
            </span>
          </article>

          <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Affected Parcels
            </span>
            <p className="font-display text-headline-lg text-[#DC2626] dark:text-[#FCA5A5] tabular-nums mt-1">
              {analysis?.summary.affectedCount ?? 0}
            </p>
            <span className="font-mono text-[11px] text-light-on-surface-variant">
              {analysis
                ? `${analysis.summary.fullAcquisitionCount} Full • ${analysis.summary.majorImpactCount} Major • ${analysis.summary.partialWideningCount} Partial`
                : 'No intersections yet'}
            </span>
          </article>

          <article className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Private Land Acquired
            </span>
            <p className="font-display text-headline-lg text-deep-emerald dark:text-luminous-mint tabular-nums mt-1">
              {analysis ? `${analysis.summary.totalAffectedGuntha} g` : '0 g'}
            </p>
            <span className="font-mono text-xs text-light-on-surface-variant">
              {analysis
                ? `${analysis.summary.totalAffectedSqm.toLocaleString('en-IN')} sq.m`
                : '0 sq.m'}
            </span>
          </article>

          <article className="rounded-xl bg-forest-slate text-on-forest-slate p-gutter-lg shadow-md">
            <span className="font-label text-label-sm text-luminous-mint">
              Total Govt Compensation
            </span>
            <p className="font-display text-headline-lg text-white tabular-nums mt-1">
              {analysis
                ? formatInr(analysis.summary.totalCompensationInr)
                : '₹0'}
            </p>
            <span className="font-mono text-[11px] text-white/75">
              Incl. {multiplierFactor}x + {solatiumPercent}% Solatium
            </span>
          </article>
        </section>
      )}

      {/* AFFECTED OWNERS & COMPENSATION TABLE (ADMIN & OFFICER ONLY) */}
      {!isCitizen && (
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Affected Owners &amp; Compensation Award Sheet (
                {filteredParcels.length})
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Exact per-sq.meter and Guntha breakdown under RFCTLARR 2013
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Search survey, owner, village..."
                className="px-4 py-2 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-body-sm"
              />
              <button
                type="button"
                disabled={affectedParcels.length === 0}
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-label-sm disabled:opacity-45"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  download
                </span>
                <span>Download CSV</span>
              </button>
            </div>
          </header>

          {filteredParcels.length === 0 ? (
            <div className="p-10 text-center text-light-on-surface-variant font-body text-body-md">
              {isAdmin
                ? 'Draw an acquisition zone on the map or select a saved project to inspect affected parcels and ₹ compensation.'
                : 'Select a saved project above to review intersecting parcels and ₹ compensation.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1100px]">
                <thead>
                  <tr className="border-b border-light-outline dark:border-dark-outline">
                    <th className="py-3 pr-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                      # / Survey
                    </th>
                    <th className="py-3 px-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                      Owner &amp; KYC
                    </th>
                    <th className="py-3 px-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                      Location
                    </th>
                    <th className="py-3 px-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                      Affected Sq.m / Guntha
                    </th>
                    <th className="py-3 px-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                      Rate / Sq.m
                    </th>
                    <th className="py-3 px-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                      Total Compensation
                    </th>
                    <th className="py-3 px-3 font-label text-label-sm uppercase text-light-on-surface-variant">
                      Impact
                    </th>
                    <th className="py-3 pl-3 text-right font-label text-label-sm uppercase text-light-on-surface-variant">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline dark:divide-dark-outline">
                  {filteredParcels.map((p) => {
                    const sev = getSeverityBadge(p.impactSeverity);
                    return (
                      <tr
                        key={p.propertyId}
                        className="hover:bg-light-surface/70 dark:hover:bg-dark-surface/50"
                      >
                        <td className="py-3.5 pr-3 whitespace-nowrap font-mono text-mono-sm">
                          <span className="font-bold">#{p.sequenceIndex}</span> •{' '}
                          {p.surveyNumber}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-body text-body-sm font-medium">
                                {p.owner?.fullName || 'Unassigned'}
                              </span>
                              <KycBadge
                                verified={p.owner?.isKycVerified}
                                compact
                              />
                            </div>
                            <span className="font-mono text-[11px] text-light-on-surface-variant">
                              {p.owner?.phone || p.owner?.email || '—'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-body-sm text-light-on-surface-variant">
                          {[p.village, p.district].filter(Boolean).join(', ')}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap font-mono text-xs tabular-nums">
                          <div className="font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
                            {p.affectedAreaSqm.toLocaleString('en-IN')} sq.m
                          </div>
                          <div className="text-light-on-surface-variant">
                            {p.affectedAreaGuntha} Guntha
                          </div>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap font-mono text-xs tabular-nums">
                          ₹{p.ratePerSqm.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap font-mono text-mono-sm font-bold text-deep-emerald dark:text-luminous-mint tabular-nums">
                          {formatInr(p.totalCompensationInr)}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span className="font-mono text-xs font-bold tabular-nums">
                              {p.affectedPercentage}%
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full font-label text-[11px] ${sev.cls}`}
                            >
                              {sev.label}
                            </span>
                            {p.encumbranceStatus && (
                              <StatusBadge status={p.encumbranceStatus} />
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleLocateOnMap(p.propertyId)}
                              className="px-3 py-1.5 rounded-full border border-light-outline-variant font-label text-xs hover:border-mint-emerald"
                            >
                              Locate
                            </button>
                            <button
                              type="button"
                              onClick={() => setNoticeParcel(p)}
                              className="px-3 py-1.5 rounded-full bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/35 font-label text-xs text-on-soft-sage dark:text-luminous-mint"
                            >
                              Print Notice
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
      )}

      {/* COMPENSATION CLAIMS & DISBURSAL TRACKER */}
      {selectedProject && (claims.length > 0 || (isCitizen && myAffectedParcels.length > 0)) && (
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-light-outline dark:border-dark-outline">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Compensation Claims &amp; Disbursal Ledger ({claims.length})
              </h2>
              <p className="font-body text-xs text-light-on-surface-variant">
                RFCTLARR 2013 bank acceptance / enhancement objections and Officer payout resolution
              </p>
            </div>
          </div>

          {claims.length === 0 ? (
            <p className="text-xs text-light-on-surface-variant py-4 text-center">
              No claims filed for this acquisition yet. Use &ldquo;File Claim / Bank Details&rdquo; on your affected parcel above to submit acceptance or objection.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {claims.map((claim) => {
                const draft = claimResolutionMap[claim.id] || {
                  bonusStructureInr: String(claim.bonusStructureInr || 0),
                  utrNumber: claim.utrNumber || '',
                  officerResolution: claim.officerResolution || '',
                };
                return (
                  <div
                    key={claim.id}
                    className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline p-4 flex flex-col gap-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="font-mono text-sm">
                          Survey {claim.property?.surveyNumber || 'N/A'}
                        </strong>
                        <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container border border-light-outline font-mono text-[11px]">
                          {(claim.claimType || 'COMPENSATION_ACCEPTANCE').replace(
                            /_/g,
                            ' '
                          )}
                        </span>
                        {claim.property?.encumbranceStatus && (
                          <StatusBadge status={claim.property.encumbranceStatus} />
                        )}
                      </div>
                      <StatusBadge status={claim.payoutStatus || 'PENDING_REVIEW'} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-[11px] text-light-on-surface-variant">
                      <span>
                        Landowner: {claim.owner?.fullName || 'Verified Owner'}
                      </span>
                      <span>
                        Bank / IFSC: {claim.bankAccountMasked || '—'}{' '}
                        {claim.ifscCode ? `(${claim.ifscCode})` : ''}
                      </span>
                      <span>
                        Structure Bonus: ₹
                        {(Number(claim.bonusStructureInr) || 0).toLocaleString('en-IN')}
                        {claim.utrNumber ? ` • UTR: ${claim.utrNumber}` : ''}
                      </span>
                    </div>

                    {claim.remarks && (
                      <p className="text-light-on-surface dark:text-dark-on-surface">
                        <strong>Citizen Remarks:</strong> {claim.remarks}
                      </p>
                    )}
                    {claim.officerResolution && (
                      <p className="text-deep-emerald dark:text-luminous-mint">
                        <strong>Officer / Authority Resolution:</strong>{' '}
                        {claim.officerResolution}
                      </p>
                    )}

                    {(isOfficer || isAdmin) && (
                      <div className="grid grid-cols-1 lg:grid-cols-[140px_180px_1fr_auto] gap-2 pt-2 border-t border-light-outline items-center">
                        <input
                          type="number"
                          min={0}
                          value={draft.bonusStructureInr}
                          onChange={(e) =>
                            setClaimResolutionMap((prev) => ({
                              ...prev,
                              [claim.id]: {
                                ...draft,
                                bonusStructureInr: e.target.value,
                              },
                            }))
                          }
                          placeholder="Bonus ₹"
                          className="px-2.5 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant font-mono"
                        />
                        <input
                          type="text"
                          value={draft.utrNumber}
                          onChange={(e) =>
                            setClaimResolutionMap((prev) => ({
                              ...prev,
                              [claim.id]: { ...draft, utrNumber: e.target.value },
                            }))
                          }
                          placeholder="UTR Ref (e.g. RBIUTR9021)"
                          className="px-2.5 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant font-mono"
                        />
                        <input
                          type="text"
                          value={draft.officerResolution}
                          onChange={(e) =>
                            setClaimResolutionMap((prev) => ({
                              ...prev,
                              [claim.id]: {
                                ...draft,
                                officerResolution: e.target.value,
                              },
                            }))
                          }
                          placeholder="Officer valuation / disbursal resolution notes..."
                          className="px-2.5 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={resolvingClaimId === claim.id}
                            onClick={() =>
                              handleResolveClaim(
                                claim.id,
                                'APPROVED_FOR_PAYOUT'
                              )
                            }
                            className="px-3 py-1.5 rounded-full bg-soft-indigo text-on-soft-indigo font-label text-[11px] font-semibold"
                          >
                            Approve Payout
                          </button>
                          <button
                            type="button"
                            disabled={resolvingClaimId === claim.id}
                            onClick={() =>
                              handleResolveClaim(claim.id, 'DISBURSED_UTR')
                            }
                            className="px-3 py-1.5 rounded-full bg-mint-emerald text-on-mint-emerald font-label text-[11px] font-semibold"
                          >
                            Mark Disbursed
                          </button>
                          <button
                            type="button"
                            disabled={resolvingClaimId === claim.id}
                            onClick={() =>
                              handleResolveClaim(claim.id, 'DISPUTED')
                            }
                            className="px-3 py-1.5 rounded-full bg-soft-coral text-on-soft-coral font-label text-[11px]"
                          >
                            Dispute
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Citizen Claim Submission Modal */}
      {claimParcel && selectedProject && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1150] flex items-center justify-center p-4 bg-forest-slate/70 backdrop-blur-sm"
          onClick={() => setClaimParcel(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-2xl p-gutter-lg flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-light-outline">
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Submit RFCTLARR Claim — Survey {claimParcel.surveyNumber}
                </h3>
                <p className="font-mono text-xs text-deep-emerald dark:text-luminous-mint">
                  {selectedProject.projectName} • Award:{' '}
                  {formatInr(claimParcel.totalCompensationInr)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClaimParcel(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-light-surface"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmitClaim} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="font-label text-light-on-surface-variant block mb-1">
                  Claim Action *
                </label>
                <select
                  value={claimType}
                  onChange={(e) =>
                    setClaimType(
                      e.target.value as
                        | 'BANK_KYC_AND_PAYOUT'
                        | 'AREA_MEASUREMENT_OBJECTION'
                        | 'STRUCTURE_WELL_BONUS'
                        | 'RATE_REVISION_CLAIM'
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant"
                >
                  <option value="BANK_KYC_AND_PAYOUT">
                    Accept Compensation &amp; Submit Bank Details
                  </option>
                  <option value="AREA_MEASUREMENT_OBJECTION">
                    Objection: Area / Spatial Measurement Discrepancy
                  </option>
                  <option value="STRUCTURE_WELL_BONUS">
                    Objection: Standing Structure / Well / Tree Valuation
                  </option>
                  <option value="RATE_REVISION_CLAIM">
                    Objection: Circle Rate / Multiplier Revision Claim
                  </option>
                </select>
              </div>

              {claimType === 'BANK_KYC_AND_PAYOUT' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="font-label text-light-on-surface-variant block mb-1">
                      Masked Bank Account (e.g. XXXX-4821)
                    </label>
                    <input
                      type="text"
                      value={bankAccountMasked}
                      onChange={(e) => setBankAccountMasked(e.target.value)}
                      placeholder="XXXX-XXXX-4821"
                      className="w-full px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-label text-light-on-surface-variant block mb-1">
                      IFSC Code
                    </label>
                    <input
                      type="text"
                      value={ifscCode}
                      onChange={(e) => setIfscCode(e.target.value)}
                      placeholder="SBIN0004123"
                      className="w-full px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono uppercase"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="font-label text-light-on-surface-variant block mb-1">
                  Remarks / Well, Trees, or Structure Valuation Notes
                </label>
                <textarea
                  rows={3}
                  value={claimRemarks}
                  onChange={(e) => setClaimRemarks(e.target.value)}
                  placeholder="Specify standing crops, borewell, or compound structure details..."
                  className="w-full px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClaimParcel(null)}
                  className="px-4 py-2 rounded-full border border-light-outline-variant font-label"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingClaim}
                  className="px-5 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label font-semibold disabled:opacity-50"
                >
                  {submittingClaim ? 'Submitting...' : 'Submit Claim'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Compensation Notice Modal */}
      {noticeParcel && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1150] flex items-center justify-center p-4 bg-forest-slate/70 backdrop-blur-sm overflow-y-auto"
          onClick={() => setNoticeParcel(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white text-[#0F292E] border border-gray-300 shadow-2xl p-6 sm:p-8 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gray-200 pb-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-[#1B6B4F] font-semibold">
                  GeoTrust • RFCTLARR Act 2013 Award Notice
                </p>
                <h3 className="font-headline text-xl font-bold mt-1">
                  Government Land Acquisition &amp; Compensation Notice
                </h3>
                <p className="text-xs text-gray-600 mt-0.5">
                  {projectName || 'Proposed Government Project'} (
                  {projectCode || 'GOV-DRAFT'})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoticeParcel(null)}
                className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 print:hidden"
              >
                &times;
              </button>
            </div>

            <div className="text-sm space-y-3">
              <p>
                <strong>Landowner:</strong>{' '}
                {noticeParcel.owner?.fullName || 'Registered Owner'}{' '}
                {noticeParcel.owner?.isKycVerified
                  ? '(DigiLocker Verified)'
                  : ''}{' '}
                • {noticeParcel.owner?.phone || noticeParcel.owner?.email}
              </p>

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-gray-50 border border-gray-200 p-4 text-xs font-mono">
                <div>
                  <span className="text-gray-500 block">Survey No.</span>
                  <strong className="text-sm">{noticeParcel.surveyNumber}</strong>
                </div>
                <div>
                  <span className="text-gray-500 block">Affected Area</span>
                  <strong>
                    {noticeParcel.affectedAreaSqm.toLocaleString('en-IN')} sq.m (
                    {noticeParcel.affectedAreaGuntha} Guntha •{' '}
                    {noticeParcel.affectedPercentage}%)
                  </strong>
                </div>
                <div>
                  <span className="text-gray-500 block">
                    Base Value ({noticeParcel.ratePerSqm} ₹/sq.m)
                  </span>
                  <strong>{formatInr(noticeParcel.baseCompensationInr)}</strong>
                </div>
                <div>
                  <span className="text-gray-500 block">
                    Total Award ({noticeParcel.multiplierFactor}x +{' '}
                    {noticeParcel.solatiumPercent}% Solatium)
                  </span>
                  <strong className="text-[#1B6B4F] text-sm">
                    {formatInr(noticeParcel.totalCompensationInr)}
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-200 print:hidden">
              <button
                type="button"
                onClick={() => setNoticeParcel(null)}
                className="px-4 py-2 rounded-full border border-gray-300 text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-full bg-[#0F292E] text-white text-xs font-semibold"
              >
                Print Compensation Notice
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
