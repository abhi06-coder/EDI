import api from './api';
import {
  AcquisitionAnalysisResult,
  AcquisitionCategory,
  AcquisitionClaim,
  AcquisitionSelectionMode,
  AcquisitionStatus,
  ApiResponse,
  GovernmentAcquisition,
  RoadWaypoint,
} from '../types';

export const acquisitionService = {
  async analyze(payload: {
    selectionMode: AcquisitionSelectionMode;
    geometryInput: RoadWaypoint[];
    widthMeters?: number | null;
    targetPropertyId?: string;
    ratePerSqm: number;
    multiplierFactor: number;
    solatiumPercent: number;
  }): Promise<ApiResponse<AcquisitionAnalysisResult>> {
    const res = await api.post('/acquisitions/analyze', payload);
    return res.data;
  },

  async create(payload: {
    projectName: string;
    projectCode?: string;
    projectCategory: AcquisitionCategory;
    selectionMode: AcquisitionSelectionMode;
    geometryInput: RoadWaypoint[];
    widthMeters?: number | null;
    targetPropertyId?: string;
    ratePerSqm: number;
    multiplierFactor: number;
    solatiumPercent: number;
    status?: AcquisitionStatus;
    notifyOwners?: boolean;
  }): Promise<
    ApiResponse<{
      acquisition: GovernmentAcquisition;
      analysis: AcquisitionAnalysisResult;
    }>
  > {
    const res = await api.post('/acquisitions', payload);
    return res.data;
  },

  async getAll(): Promise<ApiResponse<GovernmentAcquisition[]>> {
    const res = await api.get('/acquisitions');
    return res.data;
  },

  async getById(id: string): Promise<
    ApiResponse<{
      acquisition: GovernmentAcquisition;
      analysis: AcquisitionAnalysisResult;
    }>
  > {
    const res = await api.get(`/acquisitions/${id}`);
    return res.data;
  },

  async verify(
    id: string,
    payload: {
      status: 'OFFICER_VERIFIED' | 'DISCREPANCY_FLAGGED';
      verificationRemarks?: string;
    }
  ): Promise<ApiResponse<GovernmentAcquisition>> {
    const res = await api.patch(`/acquisitions/${id}/verify`, payload);
    return res.data;
  },

  async publish(id: string): Promise<
    ApiResponse<{
      acquisition: GovernmentAcquisition;
      analysis: AcquisitionAnalysisResult;
    }>
  > {
    const res = await api.patch(`/acquisitions/${id}/publish`);
    return res.data;
  },

  async remove(id: string): Promise<ApiResponse<void>> {
    const res = await api.delete(`/acquisitions/${id}`);
    return res.data;
  },

  async getClaims(acquisitionId: string): Promise<ApiResponse<AcquisitionClaim[]>> {
    const res = await api.get(`/acquisitions/${acquisitionId}/claims`);
    return res.data;
  },

  async submitClaim(
    acquisitionId: string,
    payload: {
      propertyId: string;
      claimType:
        | 'BANK_KYC_AND_PAYOUT'
        | 'COMPENSATION_ACCEPTANCE'
        | 'AREA_MEASUREMENT_OBJECTION'
        | 'STRUCTURE_WELL_BONUS'
        | 'RATE_REVISION_CLAIM'
        | 'OBJECTION_ENHANCEMENT';
      bankAccountMasked?: string;
      ifscCode?: string;
      remarks?: string;
    }
  ): Promise<ApiResponse<AcquisitionClaim>> {
    const res = await api.post(`/acquisitions/${acquisitionId}/claims`, payload);
    return res.data;
  },

  async resolveClaim(
    claimId: string,
    payload: {
      payoutStatus:
        | 'APPROVED_FOR_PAYOUT'
        | 'DISBURSED_UTR'
        | 'APPROVED_FOR_DISBURSAL'
        | 'DISBURSED'
        | 'DISPUTED';
      bonusStructureInr?: number;
      utrNumber?: string;
      officerResolution?: string;
    }
  ): Promise<ApiResponse<AcquisitionClaim>> {
    const res = await api.patch(
      `/acquisitions/claims/${claimId}/resolve`,
      payload
    );
    return res.data;
  },
};
