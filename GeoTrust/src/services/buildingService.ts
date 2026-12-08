import api from './api';
import {
  AiScrutinyReport,
  ApiResponse,
  BuildingPermission,
  ConstructionType,
  DcrComplianceReport,
} from '../types';

export interface BuildingPreCheckPayload {
  propertyId: string;
  projectTitle: string;
  constructionType: ConstructionType;
  proposedBuiltUpAreaSqm: number;
  groundCoverageSqm: number;
  numberOfFloors: number;
  buildingHeightMeters: number;
  abuttingRoadWidthMeters: number;
  setbacks: {
    frontMeters: number;
    rearMeters: number;
    leftMeters: number;
    rightMeters: number;
  };
  greenCompliance: {
    rainwaterHarvesting: boolean;
    solarRooftop: boolean;
    sewageTreatment: boolean;
  };
  architectName: string;
  architectLicenseNo: string;
  supportingDocIds?: string[];
}

export interface BuildingPreCheckResult {
  plotAreaSqm: number;
  isPropertyApproved: boolean;
  legalBlockers: string[];
  dcrComplianceReport: DcrComplianceReport;
  aiScrutinyReport: AiScrutinyReport;
}

export const buildingService = {
  async preCheck(
    payload: BuildingPreCheckPayload
  ): Promise<ApiResponse<BuildingPreCheckResult>> {
    const res = await api.post('/building-permissions/pre-check', payload);
    return res.data;
  },

  async submit(
    payload: BuildingPreCheckPayload
  ): Promise<ApiResponse<BuildingPermission>> {
    const res = await api.post('/building-permissions', payload);
    return res.data;
  },

  async getAll(): Promise<ApiResponse<BuildingPermission[]>> {
    const res = await api.get('/building-permissions');
    return res.data;
  },

  async getById(id: string): Promise<ApiResponse<BuildingPermission>> {
    const res = await api.get(`/building-permissions/${id}`);
    return res.data;
  },

  async officerScrutiny(
    id: string,
    payload: {
      decision:
        | 'UNDER_TECHNICAL_SCRUTINY'
        | 'OFFICER_RECOMMENDED'
        | 'CLARIFICATION_REQUIRED'
        | 'REJECTED';
      officerRemarks?: string;
    }
  ): Promise<ApiResponse<BuildingPermission>> {
    const res = await api.patch(
      `/building-permissions/${id}/officer-scrutiny`,
      payload
    );
    return res.data;
  },

  async authorityDecision(
    id: string,
    payload: {
      decision: 'COMMENCEMENT_APPROVED' | 'REJECTED';
      authorityRemarks?: string;
    }
  ): Promise<ApiResponse<BuildingPermission>> {
    const res = await api.patch(
      `/building-permissions/${id}/authority-decision`,
      payload
    );
    return res.data;
  },

  async updateStage(
    id: string,
    payload: {
      action:
        | 'REQUEST_PLINTH_INSPECTION'
        | 'REQUEST_OC_INSPECTION'
        | 'PLINTH_VERIFIED'
        | 'OCCUPANCY_GRANTED';
      remarks?: string;
    }
  ): Promise<ApiResponse<BuildingPermission>> {
    const res = await api.patch(`/building-permissions/${id}/stage`, payload);
    return res.data;
  },
};
