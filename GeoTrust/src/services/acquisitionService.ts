import api from './api';
import {
  AcquisitionAnalysisResult,
  AcquisitionCategory,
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
};
