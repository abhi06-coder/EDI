export type Role = 'USER' | 'VERIFICATION_OFFICER' | 'ADMIN';

export type ApplicationStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'ADDITIONAL_INFO_REQUIRED'
  | 'RESUBMITTED'
  | 'APPROVED'
  | 'REJECTED';

export type DocumentType =
  | 'PROPERTY_RECORD'
  | 'OWNERSHIP_DOCUMENT'
  | 'TAX_RECEIPT'
  | 'SURVEY_MAP'
  | 'NA_ORDER'
  | 'BUILDING_PLAN'
  | 'STRUCTURAL_CERTIFICATE'
  | 'OTHER';

export type DocumentReviewStatus = 'PENDING' | 'UNDER_REVIEW' | 'ACCEPTED' | 'REJECTED';

export type VerificationDecision =
  | 'IN_PROGRESS'
  | 'REQUEST_INFORMATION'
  | 'RECOMMEND_APPROVAL'
  | 'RECOMMEND_REJECTION'
  | 'APPROVED'
  | 'REJECTED';

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  role: Role;
  isActive?: boolean;
  isKycVerified?: boolean;
  kycProvider?: string | null;
  kycVerifiedAt?: string | null;
  assignedRegion?: string | null;
  designation?: string | null;
  employeeBadgeId?: string | null;
  officeAddress?: string | null;
  createdAt?: string;
}

export interface Property {
  id: string;
  ownerId?: string | null;
  createdById: string;
  surveyNumber: string;
  propertyType: string;
  area: number | string;
  areaUnit: string;
  address: string;
  village?: string | null;
  taluka?: string | null;
  district: string;
  state: string;
  pincode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  boundary?: [number, number][] | null;
  ulpin?: string | null;
  khataNumber?: string | null;
  occupancyClass?: 'CLASS_I' | 'CLASS_II_RESTRICTED' | string;
  landUseType?: string;
  chaturseem?: {
    north?: string;
    south?: string;
    east?: string;
    west?: string;
  } | null;
  encumbranceStatus?:
    | 'CLEAR'
    | 'BANK_MORTGAGE'
    | 'COURT_STAY'
    | 'GOVT_ACQUISITION_FREEZE'
    | string;
  encumbranceDetails?: {
    authorityOrBank?: string;
    referenceNo?: string;
    amountInr?: number;
    remarks?: string;
    updatedAt?: string;
  } | null;
  deletionRequested?: boolean;
  deletionStatus?: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
  deletionReason?: string | null;
  deletionOfficerRemarks?: string | null;
  deletionRequestedAt?: string | null;
  deletionReviewedAt?: string | null;
  owner?: {
    id: string;
    fullName: string;
    email: string;
    isKycVerified?: boolean;
  } | null;
  createdBy?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  applications?: {
    id: string;
    applicationNumber: string;
    status: ApplicationStatus;
  }[];
  acquisitionClaims?: AcquisitionClaim[];
  createdAt: string;
  updatedAt: string;
  documents?: DocumentItem[];
}

export interface NearbyBoundary {
  id: string;
  surveyNumber: string;
  village?: string | null;
  district: string;
  status: string;
  boundary: [number, number][];
}

export interface BoundaryOverlapConflict {
  propertyId: string;
  surveyNumber: string;
  village?: string | null;
  district: string;
  overlapAreaSqMeters: number;
  overlapAreaGuntha: number;
  overlapPolygon: [number, number][];
  overlapPolygons?: [number, number][][];
  conflictingCornerIndices?: number[];
}

export interface BoundaryOverlapResult {
  hasOverlap: boolean;
  conflicts: BoundaryOverlapConflict[];
}

export interface DocumentItem {
  id: string;
  propertyId?: string | null;
  uploadedById: string;
  documentType: DocumentType;
  fileName: string;
  mimeType: string;
  fileSha256?: string | null;
  customLabel?: string | null;
  note?: string | null;
  reviewStatus: DocumentReviewStatus;
  reviewRemarks?: string | null;
  uploadedAt: string;
}

export interface StatusHistoryItem {
  id: string;
  applicationId: string;
  previousStatus?: string | null;
  newStatus: ApplicationStatus;
  remarks?: string | null;
  changedAt: string;
  changedBy?: {
    fullName: string;
  };
}

export interface VerificationRecord {
  id: string;
  applicationId: string;
  officerId: string;
  remarks: string;
  decision: VerificationDecision;
  reviewedAt: string;
  officer?: {
    fullName: string;
  };
}

export interface Application {
  id: string;
  applicationNumber: string;
  propertyId: string;
  applicantId: string;
  assignedOfficerId?: string | null;
  status: ApplicationStatus;
  applicationType: string;
  applicantRemarks?: string | null;
  submittedAt: string;
  updatedAt: string;
  property?: Property;
  applicant?: {
    fullName: string;
    email: string;
    isKycVerified?: boolean;
  };
  assignedOfficer?: {
    fullName: string;
  };
  statusHistory?: StatusHistoryItem[];
  verificationRecords?: VerificationRecord[];
  applicationDocuments?: {
    document: DocumentItem;
  }[];
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export type RoadType =
  | 'VILLAGE_ROAD'
  | 'DP_ROAD'
  | 'DISTRICT_ROAD'
  | 'STATE_HIGHWAY'
  | 'NATIONAL_HIGHWAY';

export type RoadStatus = 'PROPOSED' | 'UNDER_SURVEY' | 'NOTIFIED' | 'APPROVED';

export type ImpactSeverity =
  | 'FULL_ACQUISITION'
  | 'MAJOR_IMPACT'
  | 'PARTIAL_WIDENING';

export interface RoadWaypoint {
  lat: number;
  lng: number;
}

export interface GeoJsonPolygonGeometry {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: number[][][] | number[][][][];
}

export interface AffectedParcelImpact {
  chainageIndex: number;
  chainageMeters: number;
  propertyId: string;
  surveyNumber: string;
  propertyType: string;
  village: string | null;
  taluka: string | null;
  district: string;
  state: string;
  verificationStatus: string;
  encumbranceStatus?: string;
  totalParcelAreaSqm: number;
  totalParcelAreaGuntha: number;
  affectedAreaSqm: number;
  affectedAreaGuntha: number;
  affectedAreaAcres: number;
  affectedPercentage: number;
  impactSeverity: ImpactSeverity;
  intersectionGeometry: GeoJsonPolygonGeometry;
  boundary: [number, number][];
  latitude: number | null;
  longitude: number | null;
  owner: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  } | null;
}

export interface CorridorImpactSummary {
  affectedCount: number;
  totalAffectedSqm: number;
  totalAffectedGuntha: number;
  totalAffectedAcres: number;
  fullAcquisitionCount: number;
  majorImpactCount: number;
  partialWideningCount: number;
}

export interface CorridorAnalysisResult {
  centerline: RoadWaypoint[];
  widthMeters: number;
  totalLengthMeters: number;
  corridorAreaSqm: number;
  corridorAreaGuntha: number;
  corridorAreaAcres: number;
  corridorPolygon: GeoJsonPolygonGeometry;
  affectedParcels: AffectedParcelImpact[];
  summary: CorridorImpactSummary;
}

export interface RoadCorridor {
  id: string;
  name: string;
  roadCode?: string | null;
  roadType: RoadType;
  widthMeters: number;
  centerline: RoadWaypoint[];
  corridorPolygon: GeoJsonPolygonGeometry;
  totalLengthMeters: number;
  corridorAreaSqm: number;
  status: RoadStatus;
  createdById: string;
  createdBy?: {
    id: string;
    fullName: string;
    role: Role;
  };
  createdAt: string;
  updatedAt: string;
  summary?: CorridorImpactSummary;
}

export type AcquisitionCategory =
  | 'GOVT_BUILDING'
  | 'ROAD_HIGHWAY'
  | 'METRO_RAILWAY'
  | 'DAM_IRRIGATION'
  | 'SCHOOL_HOSPITAL'
  | 'INDUSTRIAL_CORRIDOR'
  | 'PUBLIC_UTILITY'
  | 'PUBLIC_INFRASTRUCTURE';

export type AcquisitionSelectionMode = 'POLYGON' | 'CORRIDOR';

export type AcquisitionStatus =
  | 'PROPOSED'
  | 'OFFICER_VERIFIED'
  | 'DISCREPANCY_FLAGGED'
  | 'AWARD_PUBLISHED'
  | 'NOTIFIED'
  | 'COMPLETED';

export interface AcquisitionParcelImpact {
  sequenceIndex: number;
  chainageMeters: number | null;
  propertyId: string;
  surveyNumber: string;
  propertyType: string;
  village: string | null;
  taluka: string | null;
  district: string;
  state: string;
  verificationStatus: string;
  encumbranceStatus?: string;
  totalParcelAreaSqm: number;
  totalParcelAreaGuntha: number;
  affectedAreaSqm: number;
  affectedAreaGuntha: number;
  affectedAreaAcres: number;
  affectedPercentage: number;
  impactSeverity: ImpactSeverity;
  ratePerSqm: number;
  multiplierFactor: number;
  solatiumPercent: number;
  baseCompensationInr: number;
  totalCompensationInr: number;
  intersectionGeometry: GeoJsonPolygonGeometry;
  boundary: [number, number][];
  latitude: number | null;
  longitude: number | null;
  owner: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    isKycVerified: boolean;
  } | null;
}

export interface AcquisitionSummary {
  affectedCount: number;
  totalAffectedSqm: number;
  totalAffectedGuntha: number;
  totalAffectedAcres: number;
  totalBaseCompensationInr: number;
  totalCompensationInr: number;
  fullAcquisitionCount: number;
  majorImpactCount: number;
  partialWideningCount: number;
}

export interface AcquisitionAnalysisResult {
  selectionMode: AcquisitionSelectionMode;
  geometryInput: RoadWaypoint[];
  widthMeters: number | null;
  totalLengthMeters: number | null;
  totalAreaSqm: number;
  totalAreaGuntha: number;
  totalAreaAcres: number;
  ratePerSqm: number;
  multiplierFactor: number;
  solatiumPercent: number;
  acquisitionPolygon: GeoJsonPolygonGeometry;
  affectedParcels: AcquisitionParcelImpact[];
  summary: AcquisitionSummary;
}

export interface GovernmentAcquisition {
  id: string;
  projectName: string;
  projectCode?: string | null;
  projectCategory: AcquisitionCategory;
  selectionMode: AcquisitionSelectionMode;
  widthMeters?: number | null;
  geometryInput: RoadWaypoint[];
  acquisitionPolygon: GeoJsonPolygonGeometry;
  totalAreaSqm: number;
  ratePerSqm: number;
  multiplierFactor: number;
  solatiumPercent: number;
  status: AcquisitionStatus;
  createdById: string;
  verifiedById?: string | null;
  verifiedAt?: string | null;
  verificationRemarks?: string | null;
  createdBy?: {
    id: string;
    fullName: string;
    role: Role;
  };
  verifiedBy?: {
    id: string;
    fullName: string;
    role: Role;
  } | null;
  createdAt: string;
  updatedAt: string;
  summary?: AcquisitionSummary;
}

export interface AcquisitionClaim {
  id: string;
  acquisitionId: string;
  propertyId: string;
  ownerId: string;
  claimType: 'COMPENSATION_ACCEPTANCE' | 'OBJECTION_ENHANCEMENT' | string;
  remarks?: string | null;
  bonusStructureInr: number;
  bankAccountMasked?: string | null;
  ifscCode?: string | null;
  payoutStatus:
    | 'PENDING_REVIEW'
    | 'APPROVED_FOR_PAYOUT'
    | 'DISBURSED_UTR'
    | 'APPROVED_FOR_DISBURSAL'
    | 'DISBURSED'
    | 'DISPUTED'
    | string;
  utrNumber?: string | null;
  officerResolution?: string | null;
  acquisition?: {
    id: string;
    projectName: string;
    status: string;
  } | null;
  createdAt: string;
  updatedAt: string;
  property?: {
    id: string;
    surveyNumber: string;
    ulpin?: string | null;
    encumbranceStatus?: string;
  };
  owner?: {
    id: string;
    fullName: string;
    email: string;
    isKycVerified?: boolean;
  };
}

export type ConstructionType =
  | 'NEW_RESIDENTIAL'
  | 'COMMERCIAL_BUILDING'
  | 'INDUSTRIAL_SHED'
  | 'EXTENSION_RENOVATION'
  | 'COMPOUND_WALL';

export type BuildingPermissionStatus =
  | 'SUBMITTED'
  | 'UNDER_TECHNICAL_SCRUTINY'
  | 'CLARIFICATION_REQUIRED'
  | 'OFFICER_RECOMMENDED'
  | 'COMMENCEMENT_APPROVED'
  | 'PLINTH_VERIFIED'
  | 'OCCUPANCY_GRANTED'
  | 'REJECTED';

export interface DcrCheckItem {
  code: string;
  label: string;
  passed: boolean;
  actual: string;
  required: string;
  severity: 'PASS' | 'WARNING' | 'BLOCKER';
}

export interface DcrComplianceReport {
  permissibleFsi: number;
  proposedFsi: number;
  fsiPassed: boolean;
  groundCoveragePercent: number;
  maxGroundCoveragePercent: number;
  coveragePassed: boolean;
  setbacksPassed: boolean;
  heightPassed: boolean;
  maxPermissibleHeightMeters: number;
  rainwaterPassed: boolean;
  naOrderRequired: boolean;
  encumbranceClear: boolean;
  overallDcrPassed: boolean;
  developmentFeeInr: number;
  checks: DcrCheckItem[];
}

export interface AiScrutinyReport {
  engine: 'GEMINI_MULTIMODAL' | 'DETERMINISTIC_FALLBACK';
  trustScore: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  extractedMetadata: {
    surveyNumberFound: string;
    areaMentioned: string;
    architectVerified: boolean;
    documentCountAnalyzed: number;
  };
  discrepancies: string[];
  recommendations: string[];
  executiveBrief: string;
  analyzedAt: string;
}

export interface BuildingPermission {
  id: string;
  permitNumber: string;
  propertyId: string;
  applicantId: string;
  projectTitle: string;
  constructionType: ConstructionType;
  plotAreaSqm: number;
  proposedBuiltUpAreaSqm: number;
  groundCoverageSqm: number;
  proposedFsi: number;
  permissibleFsi: number;
  numberOfFloors: number;
  buildingHeightMeters: number;
  abuttingRoadWidthMeters: number;
  setbacks: {
    frontMeters: number;
    rearMeters: number;
    leftMeters: number;
    rightMeters: number;
  };
  architectName: string;
  architectLicenseNo: string;
  greenCompliance: {
    rainwaterHarvesting: boolean;
    solarRooftop: boolean;
    sewageTreatment: boolean;
  };
  developmentFeeInr: number;
  dcrComplianceReport: DcrComplianceReport;
  aiScrutinyReport?: AiScrutinyReport | null;
  supportingDocIds: string[];
  supportingDocuments?: DocumentItem[];
  status: BuildingPermissionStatus;
  reviewedById?: string | null;
  approvedById?: string | null;
  officerRemarks?: string | null;
  authorityRemarks?: string | null;
  ccIssuedAt?: string | null;
  ocIssuedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  property?: Property;
  applicant?: {
    id: string;
    fullName: string;
    email: string;
    phone?: string | null;
    isKycVerified?: boolean;
  };
  reviewedBy?: { id: string; fullName: string } | null;
  approvedBy?: { id: string; fullName: string } | null;
}

export interface PublicParcelSearchResult {
  id: string;
  ulpin?: string | null;
  surveyNumber: string;
  khataNumber?: string | null;
  propertyType: string;
  occupancyClass: string;
  landUseType: string;
  chaturseem?: {
    north?: string;
    south?: string;
    east?: string;
    west?: string;
  } | null;
  encumbranceStatus: string;
  encumbranceSummary?: {
    authorityOrBank: string | null;
    referenceNo: string | null;
    remarks: string | null;
  } | null;
  area: number | string;
  areaUnit: string;
  areaSqm?: number;
  village?: string | null;
  taluka?: string | null;
  district: string;
  state: string;
  latitude?: number | null;
  longitude?: number | null;
  centroid?: { lat: number; lng: number } | null;
  boundary?: [number, number][] | null;
  owner?: {
    id: string;
    fullName: string;
    email: string;
    isKycVerified?: boolean;
  } | null;
  verificationStatus: string;
  verificationReference?: string | null;
  sanctionedBuildingPermits: {
    id: string;
    permitNumber: string;
    projectTitle: string;
    constructionType: string;
    proposedFsi: number;
    permissibleFsi: number;
    numberOfFloors: number;
    status: BuildingPermissionStatus;
    ccIssuedAt?: string | null;
    ocIssuedAt?: string | null;
  }[];
}

export interface LedgerBlock {
  id: string;
  blockIndex: number;
  previousHash: string;
  timestamp: string;
  actorId?: string | null;
  actorRole: string;
  eventType: string;
  entityType: string;
  entityId: string;
  ulpin?: string | null;
  payloadHash: string;
  blockHash: string;
  summary: string;
}

export type LedgerTamperType =
  | 'DATA_HASH_MISMATCH'
  | 'BROKEN_PREVIOUS_HASH_LINK'
  | 'SEQUENCE_GAP';

export interface TamperedBlockDetail {
  tamperType: LedgerTamperType;
  blockIndex: number;
  blockId: string;
  ulpin: string | null;
  surveyNumber: string | null;
  action: string;
  eventType: string;
  entityType: string;
  entityId: string;
  timestamp: string;
  reason: string;
  expectedHash: string;
  storedHash: string;
}

export interface LedgerChainVerification {
  isValid: boolean;
  totalBlocks: number;
  verifiedBlocks: number;
  totalBlocksVerified?: number;
  brokenBlockIndex: number | null;
  latestBlockHash: string | null;
  tamperedBlocks?: TamperedBlockDetail[];
  reason: string;
}

export interface DocumentIntegrityResult {
  documentId: string;
  fileName: string;
  storedSha256: string | null;
  liveSha256: string | null;
  integrityStatus: 'MATCH' | 'TAMPERED' | 'UNHASHED_LEGACY';
  verifiedAt: string;
}

export interface RecommendedOfficerCandidate {
  officerId: string;
  fullName: string;
  email: string;
  assignedRegion?: string | null;
  pendingCount: number;
  distanceKm: number | null;
  aiMatchScore: number;
  aiRecommendationReason: string;
}

export interface UserActivityResponse {
  user: User;
  assignedApplications: Application[];
  assignedPermits: Array<{
    id: string;
    permitNumber: string;
    projectTitle: string;
    status: string;
    updatedAt: string;
    property?: { surveyNumber?: string; ulpin?: string | null };
  }>;
  ownedProperties: Property[];
  submittedPermits: Array<{
    id: string;
    permitNumber: string;
    projectTitle: string;
    status: string;
    createdAt: string;
    property?: { surveyNumber?: string; ulpin?: string | null };
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    details?: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

export interface SanctionedRegistryRecord {
  id: string;
  category: 'BANDHKAM' | 'GOVT' | 'NA';
  reference: string;
  ulpin?: string | null;
  title: string;
  subtitle: string;
  applicantOrAuthority: string;
  status: string;
  sanctionedAt: string;
  propertyId?: string | null;
  applicationId?: string | null;
  permitNumber?: string | null;
}

export interface SanctionedRegistryResponse {
  counts: {
    ALL: number;
    BANDHKAM: number;
    GOVT: number;
    NA: number;
  };
  sanctions: SanctionedRegistryRecord[];
}

export interface PublicGovernanceStats {
  totalParcels: number;
  verifiedParcels: number;
  totalAreaSqm: number;
  bandhkamPermits: number;
  sanctionedPermits: number;
  activeAcquisitions: number;
  ledgerBlocks: number;
}

export interface ViewportBoundsQuery {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  limit?: number;
}

export interface RegionParcelCount {
  district: string;
  count: number;
  lat: number;
  lng: number;
}
