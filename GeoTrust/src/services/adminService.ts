import api from './api';
import { ApiResponse } from '../types';

export interface BulkPlotImportPayloadItem {
  surveyNumber: string;
  village: string;
  taluka?: string;
  district: string;
  landUseType?: string;
  occupancyClass?: string;
  khataNumber?: string;
  ownerEmail?: string;
  verificationStatus?: 'APPROVED' | 'SUBMITTED';
  encumbranceStatus?: 'CLEAR' | 'BANK_MORTGAGE' | 'COURT_STAY';
  chaturseem?: {
    north?: string;
    south?: string;
    east?: string;
    west?: string;
  };
  coordinates: [number, number][];
}

export interface BulkPlotImportResult {
  createdCount: number;
  skippedCount: number;
  errors: string[];
}

export const adminService = {
  async bulkImportParcels(
    items: BulkPlotImportPayloadItem[]
  ): Promise<ApiResponse<BulkPlotImportResult>> {
    const res = await api.post('/admin/parcels/bulk-import', { items });
    return res.data;
  },
};
