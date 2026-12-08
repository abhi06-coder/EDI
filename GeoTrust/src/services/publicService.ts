import api from './api';
import { ApiResponse, PublicParcelSearchResult } from '../types';

export const publicService = {
  async searchParcels(
    query: string
  ): Promise<ApiResponse<PublicParcelSearchResult[]>> {
    const res = await api.get(
      `/public/parcels/search?q=${encodeURIComponent(query)}`
    );
    return res.data;
  },
};
