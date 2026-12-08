import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { propertyService } from '../services/propertyService';
import { documentService } from '../services/documentService';
import {
  BuildingPreCheckResult,
  buildingService,
} from '../services/buildingService';
import {
  AiScrutinyReport,
  BuildingPermission,
  BuildingPermissionStatus,
  ConstructionType,
  DcrCheckItem,
  DcrComplianceReport,
  DocumentItem,
  DocumentType,
  Property,
} from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { KycBadge } from '../components/common/KycBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { DocumentViewerModal } from '../components/common/DocumentViewerModal';
import { generateQrMatrix } from '../utils/qrCode';

function safeParseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return (parsed ?? fallback) as T;
    } catch {
      return fallback;
    }
  }
  if (typeof value === 'object') return value as T;
  return fallback;
}

function safeNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function safeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        return String(obj.finding || obj.message || obj.label || '').trim();
      }
      return '';
    })
    .filter(Boolean);
}

function normalizeDcrReport(
  raw: unknown,
  fallbackPermit?: Partial<BuildingPermission>
): DcrComplianceReport {
  const obj = safeParseJson<Record<string, unknown>>(raw, {});
  const rawChecks = Array.isArray(obj.checks)
    ? obj.checks
    : Array.isArray(obj.rules)
    ? obj.rules
    : [];

  const checks: DcrCheckItem[] = rawChecks.map((item, idx) => {
    const c = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    const passed = Boolean(c.passed ?? c.ok ?? true);
    const sev =
      c.severity === 'PASS' ||
      c.severity === 'WARNING' ||
      c.severity === 'BLOCKER'
        ? c.severity
        : passed
        ? 'PASS'
        : 'WARNING';
    return {
      code: String(c.code || `DCR_CHECK_${idx}`),
      label: String(c.label || c.name || `Rule ${idx + 1}`),
      passed,
      actual: String(c.actual ?? 'Checked'),
      required: String(c.required ?? 'UDCPR'),
      severity: sev,
    };
  });

  const proposedFsi = safeNumber(
    obj.proposedFsi ?? fallbackPermit?.proposedFsi,
    0
  );
  const permissibleFsi = safeNumber(
    obj.permissibleFsi ?? fallbackPermit?.permissibleFsi,
    1.1
  );

  return {
    permissibleFsi,
    proposedFsi,
    fsiPassed: Boolean(obj.fsiPassed ?? proposedFsi <= permissibleFsi),
    groundCoveragePercent: safeNumber(obj.groundCoveragePercent, 0),
    maxGroundCoveragePercent: safeNumber(obj.maxGroundCoveragePercent, 50),
    coveragePassed: Boolean(obj.coveragePassed ?? true),
    setbacksPassed: Boolean(obj.setbacksPassed ?? true),
    heightPassed: Boolean(obj.heightPassed ?? true),
    maxPermissibleHeightMeters: safeNumber(obj.maxPermissibleHeightMeters, 15),
    rainwaterPassed: Boolean(obj.rainwaterPassed ?? true),
    naOrderRequired: Boolean(obj.naOrderRequired ?? false),
    encumbranceClear: Boolean(obj.encumbranceClear ?? true),
    overallDcrPassed: Boolean(obj.overallDcrPassed ?? true),
    developmentFeeInr: safeNumber(
      obj.developmentFeeInr ?? fallbackPermit?.developmentFeeInr,
      0
    ),
    checks,
  };
}

function normalizeAiScrutiny(raw: unknown): AiScrutinyReport | null {
  if (!raw) return null;
  const obj = safeParseJson<Record<string, unknown>>(raw, {});
  if (Object.keys(obj).length === 0) return null;

  const rawScore = safeNumber(obj.trustScore ?? obj.score, 85);
  const trustScore = Math.max(0, Math.min(100, Math.round(rawScore)));
  const riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' =
    obj.riskLevel === 'LOW' ||
    obj.riskLevel === 'MEDIUM' ||
    obj.riskLevel === 'HIGH'
      ? obj.riskLevel
      : trustScore >= 80
      ? 'LOW'
      : trustScore >= 55
      ? 'MEDIUM'
      : 'HIGH';

  const discrepancies = safeStringArray(
    obj.discrepancies ?? obj.redFlags ?? obj.flags
  );
  const recommendations = safeStringArray(
    obj.recommendations ?? obj.legalChecks
  );
  const metaRaw = safeParseJson<Record<string, unknown>>(
    obj.extractedMetadata,
    {}
  );

  const executiveBrief = String(
    obj.executiveBrief ||
      obj.summary ||
      `Automated DCR & Spatial Scrutiny: Trust Score ${trustScore}/100 (${riskLevel} Risk).`
  );

  return {
    engine:
      obj.engine === 'GEMINI_MULTIMODAL'
        ? 'GEMINI_MULTIMODAL'
        : 'DETERMINISTIC_FALLBACK',
    trustScore,
    riskLevel,
    extractedMetadata: {
      surveyNumberFound: String(metaRaw.surveyNumberFound || 'Verified'),
      areaMentioned: String(metaRaw.areaMentioned || 'Verified'),
      architectVerified: Boolean(metaRaw.architectVerified ?? true),
      documentCountAnalyzed: safeNumber(metaRaw.documentCountAnalyzed, 0),
    },
    discrepancies,
    recommendations,
    executiveBrief,
    analyzedAt: String(obj.analyzedAt || new Date().toISOString()),
  };
}

function normalizeBuildingPermission(raw: BuildingPermission): BuildingPermission {
  const rawRecord = raw as unknown as Record<string, unknown>;
  const setbacksRaw = safeParseJson<Record<string, unknown>>(raw.setbacks, {});
  const greenRaw = safeParseJson<Record<string, unknown>>(
    raw.greenCompliance,
    {}
  );
  const docIdsRaw = safeParseJson<unknown[]>(raw.supportingDocIds, []);
  const supportingDocuments = Array.isArray(raw.supportingDocuments)
    ? raw.supportingDocuments
    : Array.isArray(rawRecord.documents)
    ? (rawRecord.documents as DocumentItem[])
    : [];

  return {
    ...raw,
    permitNumber: String(raw.permitNumber || 'BP-PENDING'),
    projectTitle: String(raw.projectTitle || 'Building Permission Application'),
    constructionType: (raw.constructionType || 'NEW_RESIDENTIAL') as ConstructionType,
    plotAreaSqm: safeNumber(raw.plotAreaSqm, 0),
    proposedBuiltUpAreaSqm: safeNumber(raw.proposedBuiltUpAreaSqm, 0),
    groundCoverageSqm: safeNumber(raw.groundCoverageSqm, 0),
    proposedFsi: safeNumber(raw.proposedFsi, 0),
    permissibleFsi: safeNumber(raw.permissibleFsi, 1.1),
    numberOfFloors: Math.max(1, safeNumber(raw.numberOfFloors, 1)),
    buildingHeightMeters: safeNumber(raw.buildingHeightMeters, 3.5),
    abuttingRoadWidthMeters: safeNumber(raw.abuttingRoadWidthMeters, 9),
    developmentFeeInr: safeNumber(raw.developmentFeeInr, 0),
    setbacks: {
      frontMeters: safeNumber(setbacksRaw.frontMeters, 0),
      rearMeters: safeNumber(setbacksRaw.rearMeters, 0),
      leftMeters: safeNumber(setbacksRaw.leftMeters, 0),
      rightMeters: safeNumber(setbacksRaw.rightMeters, 0),
    },
    greenCompliance: {
      rainwaterHarvesting: Boolean(greenRaw.rainwaterHarvesting),
      solarRooftop: Boolean(greenRaw.solarRooftop),
      sewageTreatment: Boolean(greenRaw.sewageTreatment),
    },
    dcrComplianceReport: normalizeDcrReport(raw.dcrComplianceReport, raw),
    aiScrutinyReport: normalizeAiScrutiny(raw.aiScrutinyReport),
    supportingDocIds: Array.isArray(docIdsRaw)
      ? docIdsRaw.filter((id): id is string => typeof id === 'string')
      : [],
    supportingDocuments,
  };
}

function normalizePreCheckResult(
  raw: BuildingPreCheckResult
): BuildingPreCheckResult {
  return {
    plotAreaSqm: safeNumber(raw?.plotAreaSqm, 0),
    isPropertyApproved: Boolean(raw?.isPropertyApproved),
    legalBlockers: safeStringArray(raw?.legalBlockers),
    dcrComplianceReport: normalizeDcrReport(raw?.dcrComplianceReport),
    aiScrutinyReport: normalizeAiScrutiny(raw?.aiScrutinyReport) || {
      engine: 'DETERMINISTIC_FALLBACK',
      trustScore: 80,
      riskLevel: 'LOW',
      extractedMetadata: {
        surveyNumberFound: 'Verified',
        areaMentioned: `${safeNumber(raw?.plotAreaSqm, 0).toFixed(2)} sq.m`,
        architectVerified: true,
        documentCountAnalyzed: 0,
      },
      discrepancies: [],
      recommendations: [],
      executiveBrief: 'Automated DCR pre-check complete.',
      analyzedAt: new Date().toISOString(),
    },
  };
}

const CONSTRUCTION_TYPES: { value: ConstructionType; label: string }[] = [
  { value: 'NEW_RESIDENTIAL', label: 'New Residential Building / Bungalow' },
  { value: 'COMMERCIAL_BUILDING', label: 'Commercial Complex / Office' },
  { value: 'INDUSTRIAL_SHED', label: 'Industrial Shed / Warehouse' },
  { value: 'EXTENSION_RENOVATION', label: 'Floor Extension / Renovation' },
  { value: 'COMPOUND_WALL', label: 'Compound Wall & Gate' },
];

const LIFECYCLE_STAGES: {
  key: BuildingPermissionStatus;
  label: string;
}[] = [
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'OFFICER_RECOMMENDED', label: 'Officer Scrutiny' },
  { key: 'COMMENCEMENT_APPROVED', label: 'Commencement (CC)' },
  { key: 'PLINTH_VERIFIED', label: 'Plinth Verified' },
  { key: 'OCCUPANCY_GRANTED', label: 'Occupancy (OC)' },
];

function getStageProgressIndex(status: BuildingPermissionStatus): number {
  switch (status) {
    case 'SUBMITTED':
    case 'UNDER_TECHNICAL_SCRUTINY':
    case 'CLARIFICATION_REQUIRED':
      return 0;
    case 'OFFICER_RECOMMENDED':
      return 1;
    case 'COMMENCEMENT_APPROVED':
      return 2;
    case 'PLINTH_VERIFIED':
      return 3;
    case 'OCCUPANCY_GRANTED':
      return 4;
    default:
      return -1;
  }
}

export const BuildingPermissionsPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isCitizen = user?.role === 'USER';
  const isOfficer = user?.role === 'VERIFICATION_OFFICER';
  const isAdmin = user?.role === 'ADMIN';

  const [permits, setPermits] = useState<BuildingPermission[]>([]);
  const [myProperties, setMyProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [showWizard, setShowWizard] = useState(false);

  // Application Wizard State
  const [propertyId, setPropertyId] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [constructionType, setConstructionType] =
    useState<ConstructionType>('NEW_RESIDENTIAL');
  const [proposedBuiltUpAreaSqm, setProposedBuiltUpAreaSqm] = useState('220');
  const [groundCoverageSqm, setGroundCoverageSqm] = useState('120');
  const [numberOfFloors, setNumberOfFloors] = useState('2');
  const [buildingHeightMeters, setBuildingHeightMeters] = useState('7.5');
  const [abuttingRoadWidthMeters, setAbuttingRoadWidthMeters] = useState('12');
  const [frontMeters, setFrontMeters] = useState('4.5');
  const [rearMeters, setRearMeters] = useState('2.0');
  const [leftMeters, setLeftMeters] = useState('1.8');
  const [rightMeters, setRightMeters] = useState('1.8');
  const [architectName, setArchitectName] = useState('');
  const [architectLicenseNo, setArchitectLicenseNo] = useState('');
  const [rainwaterHarvesting, setRainwaterHarvesting] = useState(true);
  const [solarRooftop, setSolarRooftop] = useState(true);
  const [sewageTreatment, setSewageTreatment] = useState(false);
  const [queuedFiles, setQueuedFiles] = useState<
    { file: File; docType: DocumentType; customLabel: string; note: string }[]
  >([]);

  const [preCheck, setPreCheck] = useState<BuildingPreCheckResult | null>(null);
  const [runningPreCheck, setRunningPreCheck] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Review / Inspection / Modals
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reviewingDocId, setReviewingDocId] = useState<string | null>(null);
  const [viewingDoc, setViewingDoc] = useState<DocumentItem | null>(null);
  const [certPermit, setCertPermit] = useState<BuildingPermission | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [permRes, propRes] = await Promise.all([
        buildingService.getAll(),
        isCitizen
          ? propertyService.getProperties(1, 100)
          : Promise.resolve({ success: true, data: [] as Property[] }),
      ]);
      if (permRes.success && Array.isArray(permRes.data)) {
        setPermits(permRes.data.map(normalizeBuildingPermission));
      }
      if (propRes.success && Array.isArray(propRes.data)) {
        setMyProperties(propRes.data);
      }
    } catch (err: any) {
      console.error(err);
      setError(
        err?.response?.data?.message ||
          'Failed to load Building Permissions workspace.'
      );
    } finally {
      setLoading(false);
    }
  }, [isCitizen]);

  const handleCloseDocModal = useCallback(() => {
    setViewingDoc(null);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const eligibleProperties = useMemo(
    () =>
      myProperties.filter(
        (p) =>
          p.deletionStatus !== 'APPROVED' &&
          (p.encumbranceStatus || 'CLEAR') === 'CLEAR' &&
          p.applications?.some((a) => a.status === 'APPROVED')
      ),
    [myProperties]
  );

  const uploadQueuedDocs = async (targetPropertyId: string): Promise<string[]> => {
    if (queuedFiles.length === 0) return [];
    const ids = await Promise.all(
      queuedFiles.map(async (q) => {
        const res = await documentService.uploadDocument(
          q.file,
          q.docType,
          targetPropertyId,
          q.customLabel,
          q.note
        );
        return res.data?.id;
      })
    );
    return ids.filter((id): id is string => Boolean(id));
  };

  const buildPayload = (supportingDocIds: string[] = []) => ({
    propertyId,
    projectTitle: projectTitle.trim() || 'Proposed Building Construction',
    constructionType,
    proposedBuiltUpAreaSqm: parseFloat(proposedBuiltUpAreaSqm) || 0,
    groundCoverageSqm: parseFloat(groundCoverageSqm) || 0,
    numberOfFloors: parseInt(numberOfFloors, 10) || 1,
    buildingHeightMeters: parseFloat(buildingHeightMeters) || 3.5,
    abuttingRoadWidthMeters: parseFloat(abuttingRoadWidthMeters) || 9,
    setbacks: {
      frontMeters: parseFloat(frontMeters) || 0,
      rearMeters: parseFloat(rearMeters) || 0,
      leftMeters: parseFloat(leftMeters) || 0,
      rightMeters: parseFloat(rightMeters) || 0,
    },
    greenCompliance: {
      rainwaterHarvesting,
      solarRooftop,
      sewageTreatment,
    },
    architectName: architectName.trim(),
    architectLicenseNo: architectLicenseNo.trim(),
    supportingDocIds,
  });

  const handleRunPreCheck = async () => {
    setError(null);
    if (!propertyId) {
      setError('Please select a verified & unencumbered property first.');
      return;
    }
    setRunningPreCheck(true);
    try {
      const res = await buildingService.preCheck(buildPayload([]));
      if (res.success && res.data) {
        const normalized = normalizePreCheckResult(res.data);
        setPreCheck(normalized);
        showToast(
          `DCR Pre-Check completed (Trust Score: ${normalized.aiScrutinyReport.trustScore}/100).`,
          normalized.dcrComplianceReport.overallDcrPassed ? 'success' : 'warning'
        );
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to run DCR pre-check.');
    } finally {
      setRunningPreCheck(false);
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!propertyId) {
      setError('Please select a verified & clear parcel.');
      return;
    }
    if (!projectTitle.trim() || !architectName.trim() || !architectLicenseNo.trim()) {
      setError('Project Title, Architect Name, and COA/Municipal License are required.');
      return;
    }

    setSubmitting(true);
    try {
      const docIds = await uploadQueuedDocs(propertyId);
      const res = await buildingService.submit(buildPayload(docIds));
      if (res.success && res.data) {
        showToast(
          `Bandhkam application ${res.data.permitNumber} submitted for technical scrutiny!`,
          'success'
        );
        setShowWizard(false);
        setPreCheck(null);
        setQueuedFiles([]);
        setProjectTitle('');
        await loadData();
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          'Failed to submit Bandhkam Parwanagi application.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDocumentReview = async (
    permitId: string,
    docId: string,
    reviewStatus: 'ACCEPTED' | 'REJECTED'
  ) => {
    setReviewingDocId(docId);
    try {
      const res = await documentService.reviewDocument(docId, reviewStatus);
      if (res.success && res.data) {
        setPermits((prev) =>
          prev.map((p) =>
            p.id === permitId
              ? {
                  ...p,
                  supportingDocuments: p.supportingDocuments?.map((d) =>
                    d.id === docId ? { ...d, ...res.data } : d
                  ),
                }
              : p
          )
        );
        showToast(`Document marked ${reviewStatus}.`, 'success');
      }
    } catch (err: any) {
      showToast(
        err.response?.data?.message || 'Failed to update document status.',
        'error'
      );
    } finally {
      setReviewingDocId(null);
    }
  };

  const handleOfficerScrutiny = async (
    id: string,
    decision:
      | 'UNDER_TECHNICAL_SCRUTINY'
      | 'OFFICER_RECOMMENDED'
      | 'CLARIFICATION_REQUIRED'
      | 'REJECTED'
  ) => {
    setBusyId(id);
    try {
      const res = await buildingService.officerScrutiny(id, {
        decision,
        officerRemarks: remarksMap[id]?.trim() || undefined,
      });
      if (res.success) {
        showToast(`Updated permit status to ${decision.replace(/_/g, ' ')}.`, 'success');
        await loadData();
      }
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Officer scrutiny failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAuthorityDecision = async (
    id: string,
    decision: 'COMMENCEMENT_APPROVED' | 'REJECTED'
  ) => {
    setBusyId(id);
    try {
      const res = await buildingService.authorityDecision(id, {
        decision,
        authorityRemarks: remarksMap[id]?.trim() || undefined,
      });
      if (res.success) {
        showToast(
          decision === 'COMMENCEMENT_APPROVED'
            ? 'Commencement Certificate (CC) issued!'
            : 'Building permission rejected.',
          decision === 'COMMENCEMENT_APPROVED' ? 'success' : 'info'
        );
        await loadData();
      }
    } catch (err: any) {
      showToast(
        err.response?.data?.message || 'Authority sanction decision failed.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleStageAction = async (
    id: string,
    action:
      | 'REQUEST_PLINTH_INSPECTION'
      | 'REQUEST_OC_INSPECTION'
      | 'PLINTH_VERIFIED'
      | 'OCCUPANCY_GRANTED'
  ) => {
    setBusyId(id);
    try {
      const res = await buildingService.updateStage(id, {
        action,
        remarks: remarksMap[id]?.trim() || undefined,
      });
      if (res.success) {
        showToast(`Stage action completed: ${action.replace(/_/g, ' ')}.`, 'success');
        await loadData();
      }
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Stage update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const qrMatrix = useMemo(() => {
    if (!certPermit) return [];
    const base =
      typeof window !== 'undefined' ? window.location.origin : 'https://geotrust';
    const url = `${base}/verify-land?q=${encodeURIComponent(
      certPermit.property?.ulpin || certPermit.property?.surveyNumber || certPermit.permitNumber
    )}`;
    return generateQrMatrix(url);
  }, [certPermit]);

  if (loading) {
    return <LoadingSpinner message="Loading Bandhkam Parwanagi portal..." />;
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <div className="inline-flex w-fit items-center gap-2 px-3 py-1 rounded-full bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/30 font-label text-label-sm text-on-soft-sage dark:text-luminous-mint">
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              apartment
            </span>
            <span>UDCPR Bandhkam Parwanagi • Automated DCR Scrutiny</span>
          </div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            {isOfficer
              ? 'Bandhkam Technical Scrutiny Queue'
              : isAdmin
              ? 'Municipal Building Sanction Authority'
              : 'Building & Construction Permissions'}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {isCitizen
              ? 'Run FSI & Setback Pre-Checks, apply for Commencement Certificates (CC), request Plinth inspections, and download QR Occupancy Certificates (OC).'
              : isOfficer
              ? 'Review technical document scrutiny scores, verify architectural plans, recommend sanction, and certify Plinth & OC site inspections.'
              : 'Issue official Commencement Certificates (CC) and final Occupancy Certificates (OC) for Officer-recommended plans.'}
          </p>
        </div>

        {isCitizen && (
          <button
            type="button"
            onClick={() => setShowWizard((p) => !p)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm hover:opacity-95 shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {showWizard ? 'close' : 'add'}
            </span>
            <span>
              {showWizard ? 'Close Wizard' : 'Apply for Bandhkam Parwanagi'}
            </span>
          </button>
        )}
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/35 px-gutter-md py-3 text-on-soft-coral dark:text-soft-coral font-body text-body-sm"
        >
          {error}
        </div>
      )}

      {/* CITIZEN BANDHKAM APPLICATION WIZARD */}
      {isCitizen && showWizard && (
        <form
          onSubmit={handleSubmitApplication}
          className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-outline dark:border-dark-outline">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                New Bandhkam Parwanagi (Building Permission) Wizard
              </h2>
              <p className="font-body text-xs text-light-on-surface-variant">
                Requires an APPROVED GeoTrust parcel with CLEAR encumbrance status.
              </p>
            </div>
            <KycBadge verified={user?.isKycVerified} />
          </div>

          {eligibleProperties.length === 0 ? (
            <div className="p-6 rounded-xl bg-warm-sand/50 dark:bg-warm-gold/10 border border-warm-gold/40 text-sm text-on-warm-sand dark:text-warm-gold">
              No eligible parcels found. To apply for building permission, a parcel must have an <strong>APPROVED</strong> land verification application and a <strong>CLEAR</strong> encumbrance status (no active mortgage, court stay, or govt acquisition freeze).
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Select Eligible Parcel *
                  </label>
                  <select
                    required
                    value={propertyId}
                    onChange={(e) => {
                      setPropertyId(e.target.value);
                      setPreCheck(null);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-body-sm"
                  >
                    <option value="">-- Choose Verified Parcel --</option>
                    {eligibleProperties.map((p) => (
                      <option key={p.id} value={p.id}>
                        Survey {p.surveyNumber} • ULPIN {p.ulpin || 'Pending'} (
                        {p.landUseType || 'NA_RESIDENTIAL'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Project Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder="e.g., G+1 Residential Bungalow"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-body-sm"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Construction Type *
                  </label>
                  <select
                    value={constructionType}
                    onChange={(e) =>
                      setConstructionType(e.target.value as ConstructionType)
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-body-sm"
                  >
                    {CONSTRUCTION_TYPES.map((ct) => (
                      <option key={ct.value} value={ct.value}>
                        {ct.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Structural, Road & Setback Parameters */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block">
                    Built-Up Area (sq.m) *
                  </label>
                  <input
                    type="number"
                    min={10}
                    step="any"
                    required
                    value={proposedBuiltUpAreaSqm}
                    onChange={(e) => setProposedBuiltUpAreaSqm(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block">
                    Ground Coverage (sq.m) *
                  </label>
                  <input
                    type="number"
                    min={10}
                    step="any"
                    required
                    value={groundCoverageSqm}
                    onChange={(e) => setGroundCoverageSqm(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block">
                    Floors *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    required
                    value={numberOfFloors}
                    onChange={(e) => setNumberOfFloors(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block">
                    Height (m) *
                  </label>
                  <input
                    type="number"
                    min={2}
                    step={0.1}
                    required
                    value={buildingHeightMeters}
                    onChange={(e) => setBuildingHeightMeters(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block">
                    Abutting Road (m) *
                  </label>
                  <input
                    type="number"
                    min={3}
                    step={0.5}
                    required
                    value={abuttingRoadWidthMeters}
                    onChange={(e) => setAbuttingRoadWidthMeters(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block">
                    Front Setback (m)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={frontMeters}
                    onChange={(e) => setFrontMeters(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block">
                    Rear Setback (m)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={rearMeters}
                    onChange={(e) => setRearMeters(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block">
                    Left Setback (m)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={leftMeters}
                    onChange={(e) => setLeftMeters(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block">
                    Right Setback (m)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={rightMeters}
                    onChange={(e) => setRightMeters(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block">
                    Licensed Architect / Engineer Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={architectName}
                    onChange={(e) => setArchitectName(e.target.value)}
                    placeholder="Ar. Vikramaditya Gokhale"
                    className="w-full mt-1 px-3.5 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-body-sm"
                  />
                </div>
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block">
                    COA / Municipal License Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={architectLicenseNo}
                    onChange={(e) => setArchitectLicenseNo(e.target.value)}
                    placeholder="CA/2019/104582"
                    className="w-full mt-1 px-3.5 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
                  />
                </div>
              </div>

              {/* Green Compliance Checkboxes */}
              <div className="flex flex-wrap items-center gap-5 px-3 py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rainwaterHarvesting}
                    onChange={(e) => setRainwaterHarvesting(e.target.checked)}
                    className="accent-mint-emerald"
                  />
                  <span>Rainwater Harvesting Pit</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={solarRooftop}
                    onChange={(e) => setSolarRooftop(e.target.checked)}
                    className="accent-mint-emerald"
                  />
                  <span>Solar Rooftop Provision</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sewageTreatment}
                    onChange={(e) => setSewageTreatment(e.target.checked)}
                    className="accent-mint-emerald"
                  />
                  <span>Greywater / STP Unit</span>
                </label>
              </div>

              {/* Automated FSI & DCR Pre-Check Runner + Results */}
              <div className="rounded-xl bg-soft-sage/35 dark:bg-luminous-mint/5 border border-mint-emerald/35 p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                      FSI &amp; UDCPR DCR Feasibility Pre-Check
                    </h3>
                    <p className="font-body text-xs text-light-on-surface-variant">
                      Instant check for permissible FSI, setbacks, development charges, and automated recommendations.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={runningPreCheck || !propertyId}
                    onClick={handleRunPreCheck}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-xs font-semibold disabled:opacity-45"
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      rule_settings
                    </span>
                    <span>
                      {runningPreCheck
                        ? 'Running DCR Check...'
                        : 'Run FSI & DCR Pre-Check'}
                    </span>
                  </button>
                </div>

                {preCheck && (
                  <div className="flex flex-col gap-3 pt-2 border-t border-mint-emerald/25">
                    {/* FSI Meter Bar + Development Fee */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                      <div className="rounded-lg bg-light-surface-container dark:bg-dark-surface p-3 border border-light-outline">
                        <span className="text-light-on-surface-variant block">
                          Proposed / Permissible FSI
                        </span>
                        <strong
                          className={`text-base ${
                            preCheck.dcrComplianceReport.fsiPassed
                              ? 'text-deep-emerald dark:text-luminous-mint'
                              : 'text-[#DC2626]'
                          }`}
                        >
                          {preCheck.dcrComplianceReport.proposedFsi} /{' '}
                          {preCheck.dcrComplianceReport.permissibleFsi}
                        </strong>
                        <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-700 mt-1.5 overflow-hidden">
                          <div
                            style={{
                              width: `${Math.min(
                                100,
                                (preCheck.dcrComplianceReport.proposedFsi /
                                  Math.max(
                                    0.1,
                                    preCheck.dcrComplianceReport.permissibleFsi
                                  )) *
                                  100
                              )}%`,
                            }}
                            className={`h-full ${
                              preCheck.dcrComplianceReport.fsiPassed
                                ? 'bg-mint-emerald'
                                : 'bg-[#EF4444]'
                            }`}
                          />
                        </div>
                      </div>

                      <div className="rounded-lg bg-light-surface-container dark:bg-dark-surface p-3 border border-light-outline">
                        <span className="text-light-on-surface-variant block">
                          Municipal Scrutiny &amp; Dev Fee
                        </span>
                        <strong className="text-base text-light-on-surface dark:text-dark-on-surface">
                          ₹
                          {(
                            Number(preCheck.dcrComplianceReport?.developmentFeeInr) || 0
                          ).toLocaleString('en-IN')}
                        </strong>
                        <span className="block text-[11px] text-light-on-surface-variant">
                          Plot: {(Number(preCheck.plotAreaSqm) || 0).toFixed(2)} sq.m
                        </span>
                      </div>

                      <div className="rounded-lg bg-light-surface-container dark:bg-dark-surface p-3 border border-light-outline">
                        <span className="text-light-on-surface-variant block">
                          Compliance &amp; Trust Score
                        </span>
                        <strong className="text-base text-deep-emerald dark:text-luminous-mint">
                          {preCheck.aiScrutinyReport?.trustScore ?? 0} / 100 (
                          {preCheck.aiScrutinyReport?.riskLevel || 'LOW'})
                        </strong>
                      </div>
                    </div>

                    {/* DCR Check Pills */}
                    <div className="flex flex-wrap gap-2">
                      {(Array.isArray(preCheck.dcrComplianceReport?.checks)
                        ? preCheck.dcrComplianceReport.checks
                        : []
                      ).map((c) => (
                        <span
                          key={c.code}
                          className={`px-3 py-1 rounded-full text-[11px] font-label border ${
                            c.passed
                              ? 'bg-soft-sage text-on-soft-sage border-mint-emerald/30'
                              : 'bg-soft-coral text-on-soft-coral border-on-soft-coral/35'
                          }`}
                        >
                          {c.passed ? '✓' : '✕'} {c.label}: {c.actual}
                        </span>
                      ))}
                    </div>

                    {Array.isArray(preCheck.aiScrutinyReport?.recommendations) &&
                      preCheck.aiScrutinyReport.recommendations.length > 0 && (
                        <p className="text-xs text-light-on-surface dark:text-dark-on-surface">
                          <strong>Automated Advice:</strong>{' '}
                          {preCheck.aiScrutinyReport.recommendations.join(' • ')}
                        </p>
                      )}
                  </div>
                )}
              </div>

              {/* Document Upload Section */}
              <div className="flex flex-col gap-2">
                <label className="font-label text-label-sm text-light-on-surface-variant">
                  Attach Plans &amp; Certificates (Building Plan PDF, 7/12, NA Order, Structural Stability)
                </label>
                <label className="w-fit cursor-pointer px-4 py-2 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-xs">
                  + Attach PDF / Drawing Image
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) {
                        const added = Array.from(e.target.files).map((file) => ({
                          file,
                          docType: 'BUILDING_PLAN' as DocumentType,
                          customLabel: '',
                          note: '',
                        }));
                        setQueuedFiles((prev) => [...prev, ...added]);
                      }
                    }}
                  />
                </label>

                {queuedFiles.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {queuedFiles.map((item, idx) => (
                      <div
                        key={`${item.file.name}-${idx}`}
                        className="flex flex-col gap-1.5 px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono truncate">{item.file.name}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              value={item.docType}
                              onChange={(e) => {
                                const nextType = e.target.value as DocumentType;
                                setQueuedFiles((prev) =>
                                  prev.map((f, i) =>
                                    i === idx ? { ...f, docType: nextType } : f
                                  )
                                );
                              }}
                              className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-[11px]"
                            >
                              <option value="BUILDING_PLAN">Building Plan PDF</option>
                              <option value="PROPERTY_RECORD">7/12 Extract</option>
                              <option value="NA_ORDER">Collector NA Order</option>
                              <option value="STRUCTURAL_CERTIFICATE">
                                Structural Stability Cert
                              </option>
                              <option value="OTHER">Other</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                setQueuedFiles((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="text-on-soft-coral font-bold px-1"
                            >
                              &times;
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={item.customLabel}
                          onChange={(e) => {
                            const val = e.target.value;
                            setQueuedFiles((prev) =>
                              prev.map((f, i) =>
                                i === idx ? { ...f, customLabel: val } : f
                              )
                            );
                          }}
                          placeholder="Document Label / Note (e.g., Approved Layout Sketch)"
                          className="w-full px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant text-[11px]"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2 border-t border-light-outline dark:border-dark-outline">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm disabled:opacity-50"
                >
                  {submitting
                    ? 'Running Technical Scrutiny & Submitting...'
                    : 'Submit Bandhkam Parwanagi Application'}
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* PERMITS LIST (ROLE-AWARE) */}
      <div className="flex flex-col gap-gutter-md">
        {permits.length === 0 ? (
          <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-12 text-center text-body-md text-light-on-surface-variant">
            No building permission applications recorded yet.
          </div>
        ) : (
          permits.map((permit) => {
            const stageIdx = getStageProgressIndex(permit.status);
            const ai = permit.aiScrutinyReport;
            const dcr = permit.dcrComplianceReport;
            const canDownloadQrCert =
              permit.status === 'COMMENCEMENT_APPROVED' ||
              permit.status === 'PLINTH_VERIFIED' ||
              permit.status === 'OCCUPANCY_GRANTED';

            return (
              <article
                key={permit.id}
                className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md"
              >
                {/* Header */}
                <header className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-light-outline dark:border-dark-outline">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-title-md font-bold">
                        {permit.permitNumber}
                      </span>
                      <StatusBadge status={permit.status} />
                      <span className="px-2.5 py-0.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline font-mono text-[11px]">
                        {(permit.constructionType || 'NEW_RESIDENTIAL').replace(/_/g, ' ')}
                      </span>
                    </div>
                    <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                      {permit.projectTitle}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-light-on-surface-variant">
                      <span className="font-mono">
                        Survey {permit.property?.surveyNumber || 'N/A'} • ULPIN{' '}
                        {permit.property?.ulpin || 'Pending'}
                      </span>
                      {permit.applicant && (
                        <>
                          <span>• Applicant: {permit.applicant.fullName}</span>
                          <KycBadge verified={permit.applicant.isKycVerified} compact />
                        </>
                      )}
                    </div>
                  </div>

                  {canDownloadQrCert && (
                    <button
                      type="button"
                      onClick={() => setCertPermit(permit)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm"
                    >
                      <span className="material-symbols-outlined text-sm" aria-hidden="true">
                        workspace_premium
                      </span>
                      <span>Download QR Sanction Certificate</span>
                    </button>
                  )}
                </header>

                {/* Visual Lifecycle Tracker */}
                {stageIdx >= 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {LIFECYCLE_STAGES.map((st, idx) => {
                      const done = idx <= stageIdx;
                      return (
                        <div
                          key={st.key}
                          className={`px-3 py-2 rounded-lg border text-xs font-label flex items-center gap-1.5 ${
                            done
                              ? 'bg-soft-sage/75 dark:bg-luminous-mint/15 border-mint-emerald/40 text-on-soft-sage dark:text-luminous-mint font-semibold'
                              : 'bg-light-surface dark:bg-dark-surface border-light-outline text-light-on-surface-variant opacity-70'
                          }`}
                        >
                          <span className="font-mono text-[11px]">
                            {done ? '✓' : idx + 1}.
                          </span>
                          <span className="truncate">{st.label}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Metrics & AI Scrutiny Row */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
                  {/* DCR Metrics Card */}
                  <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline p-3.5 flex flex-col gap-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-label font-semibold uppercase tracking-wider text-deep-emerald dark:text-luminous-mint">
                        UDCPR Engineering Summary
                      </span>
                      <span className="font-mono">
                        Fee: ₹{(Number(permit.developmentFeeInr) || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 font-mono">
                      <div>
                        <span className="text-light-on-surface-variant block">
                          FSI Used/Max
                        </span>
                        <strong>
                          {(Number(permit.proposedFsi) || 0).toFixed(2)} /{' '}
                          {(Number(permit.permissibleFsi) || 1.1).toFixed(2)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-light-on-surface-variant block">
                          Built-Up / Plot
                        </span>
                        <strong>
                          {(Number(permit.proposedBuiltUpAreaSqm) || 0).toFixed(0)} /{' '}
                          {(Number(permit.plotAreaSqm) || 0).toFixed(0)} m²
                        </strong>
                      </div>
                      <div>
                        <span className="text-light-on-surface-variant block">
                          Floors / Height
                        </span>
                        <strong>
                          G+{Math.max(0, (Number(permit.numberOfFloors) || 1) - 1)} (
                          {(Number(permit.buildingHeightMeters) || 0).toFixed(1)}m)
                        </strong>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(Array.isArray(dcr?.checks) ? dcr.checks : []).map((c) => (
                        <span
                          key={c.code}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-label ${
                            c.passed
                              ? 'bg-soft-sage text-on-soft-sage'
                              : 'bg-soft-coral text-on-soft-coral'
                          }`}
                        >
                          {c.passed ? '✓' : '✕'} {c.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* AI Scrutiny Card */}
                  {ai && (
                    <div className="rounded-lg bg-soft-sage/30 dark:bg-luminous-mint/5 border border-mint-emerald/30 p-3.5 flex flex-col gap-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label font-semibold text-deep-emerald dark:text-luminous-mint flex items-center gap-1">
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            verified_user
                          </span>
                          Technical Scrutiny &amp; Risk Score
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold ${
                            ai.riskLevel === 'LOW'
                              ? 'bg-soft-sage text-on-soft-sage'
                              : ai.riskLevel === 'MEDIUM'
                              ? 'bg-warm-sand text-on-warm-sand'
                              : 'bg-soft-coral text-on-soft-coral'
                          }`}
                        >
                          {ai.trustScore}/100 ({ai.riskLevel})
                        </span>
                      </div>
                      <p className="text-light-on-surface dark:text-dark-on-surface leading-relaxed">
                        {ai.executiveBrief}
                      </p>
                      {Array.isArray(ai.discrepancies) &&
                        ai.discrepancies.length > 0 && (
                          <p className="text-on-soft-coral dark:text-soft-coral">
                            <strong>Flags:</strong> {ai.discrepancies.join(' • ')}
                          </p>
                        )}
                      {Array.isArray(ai.recommendations) &&
                        ai.recommendations.length > 0 && (
                          <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            <strong>Recommendations:</strong>{' '}
                            {ai.recommendations.join(' • ')}
                          </p>
                        )}
                    </div>
                  )}
                </div>

                {/* Supporting Documents */}
                {permit.supportingDocuments &&
                  permit.supportingDocuments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {permit.supportingDocuments.map((doc) => (
                        <div
                          key={doc.id}
                          className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline px-3 py-2 flex items-center gap-2 text-xs"
                        >
                          <span className="font-mono max-w-[200px] truncate" title={doc.note || doc.fileName}>
                            {doc.customLabel ? `${doc.customLabel} (${doc.fileName})` : doc.fileName}
                          </span>
                          <StatusBadge status={doc.reviewStatus} />
                          <button
                            type="button"
                            onClick={() => setViewingDoc(doc)}
                            className="px-2.5 py-0.5 rounded-full border border-light-outline-variant font-label text-[11px] hover:border-mint-emerald"
                          >
                            View
                          </button>
                          {(isOfficer || isAdmin) && (
                            <>
                              <button
                                type="button"
                                disabled={
                                  reviewingDocId === doc.id ||
                                  doc.reviewStatus === 'ACCEPTED'
                                }
                                onClick={() =>
                                  handleDocumentReview(
                                    permit.id,
                                    doc.id,
                                    'ACCEPTED'
                                  )
                                }
                                className="px-2 py-0.5 rounded-full bg-soft-sage text-on-soft-sage font-label text-[11px] disabled:opacity-45"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                disabled={
                                  reviewingDocId === doc.id ||
                                  doc.reviewStatus === 'REJECTED'
                                }
                                onClick={() =>
                                  handleDocumentReview(
                                    permit.id,
                                    doc.id,
                                    'REJECTED'
                                  )
                                }
                                className="px-2 py-0.5 rounded-full bg-soft-coral/60 text-on-soft-coral font-label text-[11px] disabled:opacity-45"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                {/* Citizen Stage Inspection Request Buttons */}
                {isCitizen &&
                  (permit.status === 'COMMENCEMENT_APPROVED' ||
                    permit.status === 'PLINTH_VERIFIED') && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-light-outline">
                      {permit.status === 'COMMENCEMENT_APPROVED' && (
                        <button
                          type="button"
                          disabled={busyId === permit.id}
                          onClick={() =>
                            handleStageAction(
                              permit.id,
                              'REQUEST_PLINTH_INSPECTION'
                            )
                          }
                          className="px-4 py-2 rounded-full bg-forest-slate text-white font-label text-xs"
                        >
                          Request Plinth Inspection
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === permit.id}
                        onClick={() =>
                          handleStageAction(permit.id, 'REQUEST_OC_INSPECTION')
                        }
                        className="px-4 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold"
                      >
                        Request Occupancy Certificate (OC)
                      </button>
                    </div>
                  )}

                {/* Officer Controls */}
                {isOfficer &&
                  permit.status !== 'REJECTED' &&
                  permit.status !== 'OCCUPANCY_GRANTED' && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-light-outline">
                      <input
                        type="text"
                        value={remarksMap[permit.id] || ''}
                        onChange={(e) =>
                          setRemarksMap((prev) => ({
                            ...prev,
                            [permit.id]: e.target.value,
                          }))
                        }
                        placeholder="Technical scrutiny / Panchnama site inspection remarks..."
                        className="flex-1 px-3.5 py-2 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-xs"
                      />
                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        {(permit.status === 'SUBMITTED' ||
                          permit.status === 'UNDER_TECHNICAL_SCRUTINY' ||
                          permit.status === 'CLARIFICATION_REQUIRED') && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === permit.id}
                              onClick={() =>
                                handleOfficerScrutiny(
                                  permit.id,
                                  'CLARIFICATION_REQUIRED'
                                )
                              }
                              className="px-3 py-1.5 rounded-full bg-warm-sand text-on-warm-sand font-label text-xs"
                            >
                              Request Clarification
                            </button>
                            <button
                              type="button"
                              disabled={busyId === permit.id}
                              onClick={() =>
                                handleOfficerScrutiny(permit.id, 'REJECTED')
                              }
                              className="px-3 py-1.5 rounded-full bg-soft-coral text-on-soft-coral font-label text-xs"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={busyId === permit.id}
                              onClick={() =>
                                handleOfficerScrutiny(
                                  permit.id,
                                  'OFFICER_RECOMMENDED'
                                )
                              }
                              className="px-4 py-1.5 rounded-full bg-mint-emerald text-on-mint-emerald font-label text-xs font-semibold"
                            >
                              Recommend Sanction
                            </button>
                          </>
                        )}
                        {permit.status === 'COMMENCEMENT_APPROVED' && (
                          <button
                            type="button"
                            disabled={busyId === permit.id}
                            onClick={() =>
                              handleStageAction(permit.id, 'PLINTH_VERIFIED')
                            }
                            className="px-4 py-1.5 rounded-full bg-mint-emerald text-on-mint-emerald font-label text-xs font-semibold"
                          >
                            Certify Plinth Check
                          </button>
                        )}
                        {(permit.status === 'PLINTH_VERIFIED' ||
                          permit.status === 'COMMENCEMENT_APPROVED') && (
                          <button
                            type="button"
                            disabled={busyId === permit.id}
                            onClick={() =>
                              handleStageAction(permit.id, 'OCCUPANCY_GRANTED')
                            }
                            className="px-4 py-1.5 rounded-full bg-forest-slate text-white font-label text-xs font-semibold"
                          >
                            Certify Occupancy (OC)
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                {/* Admin Sanctioning Authority Controls */}
                {isAdmin &&
                  permit.status !== 'REJECTED' &&
                  permit.status !== 'OCCUPANCY_GRANTED' && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-light-outline">
                      <input
                        type="text"
                        value={remarksMap[permit.id] || ''}
                        onChange={(e) =>
                          setRemarksMap((prev) => ({
                            ...prev,
                            [permit.id]: e.target.value,
                          }))
                        }
                        placeholder="Municipal Sanction Authority remarks..."
                        className="flex-1 px-3.5 py-2 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-xs"
                      />
                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        {permit.status === 'OFFICER_RECOMMENDED' && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === permit.id}
                              onClick={() =>
                                handleAuthorityDecision(permit.id, 'REJECTED')
                              }
                              className="px-3.5 py-1.5 rounded-full bg-soft-coral text-on-soft-coral font-label text-xs"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={busyId === permit.id}
                              onClick={() =>
                                handleAuthorityDecision(
                                  permit.id,
                                  'COMMENCEMENT_APPROVED'
                                )
                              }
                              className="px-4 py-1.5 rounded-full bg-mint-emerald text-on-mint-emerald font-label text-xs font-semibold"
                            >
                              Issue Commencement Certificate (CC)
                            </button>
                          </>
                        )}
                        {(permit.status === 'COMMENCEMENT_APPROVED' ||
                          permit.status === 'PLINTH_VERIFIED') && (
                          <button
                            type="button"
                            disabled={busyId === permit.id}
                            onClick={() =>
                              handleStageAction(permit.id, 'OCCUPANCY_GRANTED')
                            }
                            className="px-4 py-1.5 rounded-full bg-forest-slate text-white font-label text-xs font-semibold"
                          >
                            Grant Occupancy Certificate (OC)
                          </button>
                        )}
                      </div>
                    </div>
                  )}
              </article>
            );
          })
        )}
      </div>

      {/* Document Viewer Modal */}
      <DocumentViewerModal
        documentId={viewingDoc?.id || null}
        fileName={viewingDoc?.fileName}
        mimeType={viewingDoc?.mimeType}
        customLabel={viewingDoc?.customLabel}
        note={viewingDoc?.note}
        onClose={handleCloseDocModal}
      />

      {/* Printable QR Sanction Certificate (CC / OC) */}
      {certPermit && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1150] flex items-center justify-center p-4 bg-forest-slate/75 backdrop-blur-sm overflow-y-auto"
          onClick={() => setCertPermit(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl bg-white text-[#0F292E] border-2 border-[#1B6B4F] shadow-2xl p-6 sm:p-8 flex flex-col gap-5 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-start justify-between gap-4 border-b-2 border-[#1B6B4F]/25 pb-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-[#1B6B4F] font-bold">
                  GeoTrust Municipal Authority • UDCPR Sanction Record
                </p>
                <h3 className="font-headline text-2xl font-bold mt-1">
                  {certPermit.status === 'OCCUPANCY_GRANTED'
                    ? 'Occupancy Certificate (OC)'
                    : 'Commencement Certificate (Bandhkam Parwanagi)'}
                </h3>
                <p className="font-mono text-xs text-gray-600 mt-0.5">
                  Permit No.: <strong>{certPermit.permitNumber}</strong> •
                  Status:{' '}
                  <strong>{(certPermit.status || 'SUBMITTED').replace(/_/g, ' ')}</strong>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl border border-gray-300 bg-white flex flex-col items-center">
                  <svg
                    width={90}
                    height={90}
                    viewBox={`0 0 ${qrMatrix.length + 4} ${qrMatrix.length + 4}`}
                  >
                    <rect
                      width={qrMatrix.length + 4}
                      height={qrMatrix.length + 4}
                      fill="#FFFFFF"
                    />
                    {qrMatrix.map((row, r) =>
                      row.map((dark, c) =>
                        dark ? (
                          <rect
                            key={`${r}-${c}`}
                            x={c + 2}
                            y={r + 2}
                            width={1}
                            height={1}
                            fill="#0F292E"
                          />
                        ) : null
                      )
                    )}
                  </svg>
                  <span className="font-mono text-[9px] text-gray-500 mt-1">
                    VERIFY SANCTION
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCertPermit(null)}
                  className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center print:hidden self-start"
                >
                  &times;
                </button>
              </div>
            </header>

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#FAF9F6] border border-[#1B6B4F]/20 p-4 text-xs font-mono">
              <div>
                <span className="text-gray-500 block">Project &amp; Survey</span>
                <strong className="text-sm">
                  {certPermit.projectTitle} (Survey{' '}
                  {certPermit.property?.surveyNumber || 'N/A'})
                </strong>
              </div>
              <div>
                <span className="text-gray-500 block">14-Digit ULPIN</span>
                <strong className="text-sm">
                  {certPermit.property?.ulpin || 'Verified Parcel'}
                </strong>
              </div>
              <div>
                <span className="text-gray-500 block">Sanctioned Built-Up &amp; FSI</span>
                <strong>
                  {(Number(certPermit.proposedBuiltUpAreaSqm) || 0).toFixed(0)} sq.m (FSI{' '}
                  {(Number(certPermit.proposedFsi) || 0).toFixed(2)} /{' '}
                  {(Number(certPermit.permissibleFsi) || 1.1).toFixed(2)})
                </strong>
              </div>
              <div>
                <span className="text-gray-500 block">Licensed Architect</span>
                <strong>
                  {certPermit.architectName} ({certPermit.architectLicenseNo})
                </strong>
              </div>
            </div>

            <footer className="flex items-center justify-between pt-3 border-t border-gray-200 print:hidden">
              <span className="font-mono text-xs text-gray-500">
                CC Issued:{' '}
                {certPermit.ccIssuedAt
                  ? new Date(certPermit.ccIssuedAt).toLocaleDateString()
                  : 'Pending'}{' '}
                {certPermit.ocIssuedAt
                  ? `• OC Issued: ${new Date(
                      certPermit.ocIssuedAt
                    ).toLocaleDateString()}`
                  : ''}
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2 rounded-full bg-[#0F292E] text-white text-xs font-semibold"
              >
                Print / Save Sanction PDF
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
};
