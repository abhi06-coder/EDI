import api from './api';
import {
  ApiResponse,
  PublicGovernanceStats,
  PublicParcelSearchResult,
  RegionParcelCount,
  ViewportBoundsQuery,
} from '../types';

export interface ParcelSearchParams extends Partial<ViewportBoundsQuery> {
  q?: string;
}

export const publicService = {
  async getStats(): Promise<ApiResponse<PublicGovernanceStats>> {
    const res = await api.get('/public/stats');
    return res.data;
  },

  async getRegionCounts(
    signal?: AbortSignal
  ): Promise<ApiResponse<RegionParcelCount[]>> {
    const res = await api.get('/public/parcels/region-counts', { signal });
    return res.data;
  },

  async searchParcels(
    queryOrParams: string | ParcelSearchParams,
    signal?: AbortSignal
  ): Promise<ApiResponse<PublicParcelSearchResult[]>> {
    const params: Record<string, string | number> =
      typeof queryOrParams === 'string'
        ? { q: queryOrParams }
        : Object.entries(queryOrParams).reduce<Record<string, string | number>>(
            (acc, [k, v]) => {
              if (v !== undefined && v !== null && v !== '') {
                acc[k] = v as string | number;
              }
              return acc;
            },
            {}
          );

    const res = await api.get('/public/parcels/search', {
      params,
      signal,
    });
    return res.data;
  },
};
