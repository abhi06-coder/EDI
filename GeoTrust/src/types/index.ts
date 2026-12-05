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
  deletionRequested?: boolean;
  deletionStatus?: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
  deletionReason?: string | null;
  deletionOfficerRemarks?: string | null;
  deletionRequestedAt?: string | null;
  deletionReviewedAt?: string | null;
  parentPropertyId?: string | null;
  isPartitionedArchived?: boolean;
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

export type TransferType = 'FULL_TRANSFER' | 'SPATIAL_PARTITION';

export type TransferReason =
  | 'SALE_DEED'
  | 'FAMILY_PARTITION'
  | 'INHERITANCE_VARAS'
  | 'GIFT_DEED'
  | 'COURT_DECREE';

export type TransferStatus =
  | 'PENDING_BUYER_ACCEPTANCE'
  | 'UNDER_OFFICER_REVIEW'
  | 'ADDITIONAL_INFO_REQUIRED'
  | 'APPROVED'
  | 'REJECTED';

export interface PartitionParcelSpec {
  surveyNumber: string;
  boundary: [number, number][];
  areaSqm: number;
}

export interface PartitionPlan {
  buyerParcel: PartitionParcelSpec;
  sellerRetainedParcel: PartitionParcelSpec;
}

export interface OwnershipTransfer {
  id: string;
  referenceNumber: string;
  propertyId: string;
  transferType: TransferType;
  reason: TransferReason;
  sellerId: string;
  buyerId: string;
  saleAmount?: number | null;
  remarks?: string | null;
  partitionPlan?: PartitionPlan | null;
  buyerAccepted: boolean;
  buyerAcceptedAt?: string | null;
  status: TransferStatus;
  reviewedById?: string | null;
  officerRemarks?: string | null;
  supportingDocIds: string[];
  supportingDocuments?: DocumentItem[];
  createdAt: string;
  updatedAt: string;
  property?: Property;
  seller?: {
    id: string;
    fullName: string;
    email: string;
    phone?: string | null;
    isKycVerified?: boolean;
  };
  buyer?: {
    id: string;
    fullName: string;
    email: string;
    phone?: string | null;
    isKycVerified?: boolean;
  };
  reviewedBy?: {
    id: string;
    fullName: string;
  } | null;
}
