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
  owner?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  createdBy?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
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
