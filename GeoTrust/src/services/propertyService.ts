import api from './api';
import {
  ApiResponse,
  BoundaryOverlapResult,
  NearbyBoundary,
  Property,
  RegionParcelCount,
  ViewportBoundsQuery,
} from '../types';

export const propertyService = {
  async getProperties(
    page = 1,
    limit = 10,
    bounds?: ViewportBoundsQuery,
    signal?: AbortSignal
  ) {
    const params: Record<string, string | number> = { page, limit };
    if (bounds) {
      params.minLat = bounds.minLat;
      params.maxLat = bounds.maxLat;
      params.minLng = bounds.minLng;
      params.maxLng = bounds.maxLng;
      if (bounds.limit) params.limit = bounds.limit;
    }
    const res = await api.get<ApiResponse<Property[]>>('/properties', {
      params,
      signal,
    });
    return res.data;
  },

  async getNearbyBoundaries(
    excludeId?: string,
    bounds?: ViewportBoundsQuery,
    signal?: AbortSignal
  ) {
    const params: Record<string, string | number> = {};
    if (excludeId) params.excludeId = excludeId;
    if (bounds) {
      params.minLat = bounds.minLat;
      params.maxLat = bounds.maxLat;
      params.minLng = bounds.minLng;
      params.maxLng = bounds.maxLng;
      if (bounds.limit) params.limit = bounds.limit;
    }
    const res = await api.get<ApiResponse<NearbyBoundary[]>>(
      '/properties/nearby-boundaries',
      { params, signal }
    );
    return res.data;
  },

  async getRegionCounts(signal?: AbortSignal) {
    const res = await api.get<ApiResponse<RegionParcelCount[]>>(
      '/properties/region-counts',
      { signal }
    );
    return res.data;
  },

  async checkBoundaryOverlap(boundary: [number, number][], excludePropertyId?: string) {
    const res = await api.post<ApiResponse<BoundaryOverlapResult>>(
      '/properties/check-overlap',
      { boundary, excludePropertyId }
    );
    return res.data;
  },

  async getPropertyById(id: string) {
    const res = await api.get<ApiResponse<Property>>(`/properties/${id}`);
    return res.data;
  },

  async createProperty(data: Partial<Property>) {
    const res = await api.post<ApiResponse<Property>>('/properties', data);
    return res.data;
  },

  async updateProperty(id: string, data: Partial<Property>) {
    const res = await api.patch<ApiResponse<Property>>(`/properties/${id}`, data);
    return res.data;
  },

  async deleteProperty(id: string) {
    const res = await api.delete<ApiResponse<null>>(`/properties/${id}`);
    return res.data;
  },

  async requestDeletion(id: string, reason: string) {
    const res = await api.post<ApiResponse<Property>>(
      `/properties/${id}/request-deletion`,
      { reason }
    );
    return res.data;
  },

  async getDeletionRequests() {
    const res = await api.get<ApiResponse<Property[]>>(
      '/properties/deletion-requests'
    );
    return res.data;
  },

  async resolveDeletionRequest(
    id: string,
    action: 'APPROVE' | 'REJECT',
    officerRemarks?: string
  ) {
    const res = await api.post<ApiResponse<Property | { resolved: string; propertyId: string }>>(
      `/properties/${id}/resolve-deletion`,
      { action, officerRemarks }
    );
    return res.data;
  },

  async updateEncumbrance(
    id: string,
    payload: {
      encumbranceStatus:
        | 'CLEAR'
        | 'BANK_MORTGAGE'
        | 'COURT_STAY'
        | 'GOVT_ACQUISITION_FREEZE';
      authorityOrBank?: string;
      referenceNo?: string;
      amountInr?: number | string | null;
      remarks?: string;
    }
  ) {
    const res = await api.post<ApiResponse<Property>>(
      `/properties/${id}/encumbrance`,
      payload
    );
    return res.data;
  },
};
