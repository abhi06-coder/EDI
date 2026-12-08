import api from './api';
import { ApiResponse, LedgerBlock, LedgerChainVerification } from '../types';

export interface LedgerListResponse {
  blocks: LedgerBlock[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const ledgerService = {
  async getBlocks(params?: {
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse<LedgerListResponse>> {
    const res = await api.get<ApiResponse<LedgerListResponse>>('/ledger', {
      params,
    });
    return res.data;
  },

  async verifyChain(): Promise<ApiResponse<LedgerChainVerification>> {
    const res = await api.get<ApiResponse<LedgerChainVerification>>(
      '/ledger/verify'
    );
    return res.data;
  },
};
