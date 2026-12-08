import api from './api';
import {
  ApiResponse,
  PublicGovernanceStats,
  PublicParcelSearchResult,
} from '../types';

export const publicService = {
  async getStats(): Promise<ApiResponse<PublicGovernanceStats>> {
    const res = await api.get('/public/stats');
    return res.data;
  },

  async searchParcels(
    query: string
  ): Promise<ApiResponse<PublicParcelSearchResult[]>> {
    const res = await api.get(
      `/public/parcels/search?q=${encodeURIComponent(query)}`
    );
    return res.data;
  },
};
