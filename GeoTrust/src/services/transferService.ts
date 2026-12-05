import api from './api';
import {
  ApiResponse,
  OwnershipTransfer,
  PartitionPlan,
  TransferReason,
  TransferType,
} from '../types';

export const transferService = {
  async getAll(): Promise<ApiResponse<OwnershipTransfer[]>> {
    const res = await api.get('/transfers');
    return res.data;
  },

  async initiate(payload: {
    propertyId: string;
    transferType: TransferType;
    reason: TransferReason;
    buyerEmail: string;
    saleAmount?: number | null;
    remarks?: string;
    supportingDocIds: string[];
    partitionPlan?: PartitionPlan | null;
  }): Promise<ApiResponse<OwnershipTransfer>> {
    const res = await api.post('/transfers', payload);
    return res.data;
  },

  async buyerRespond(
    id: string,
    accept: boolean,
    remarks?: string
  ): Promise<ApiResponse<OwnershipTransfer>> {
    const res = await api.patch(`/transfers/${id}/buyer-respond`, {
      accept,
      remarks,
    });
    return res.data;
  },

  async officerReview(
    id: string,
    payload: {
      decision: 'APPROVED' | 'REJECTED' | 'ADDITIONAL_INFO_REQUIRED';
      officerRemarks?: string;
      documentReviews?: {
        documentId: string;
        reviewStatus: 'ACCEPTED' | 'REJECTED';
        reviewRemarks?: string;
      }[];
    }
  ): Promise<ApiResponse<OwnershipTransfer>> {
    const res = await api.patch(`/transfers/${id}/officer-review`, payload);
    return res.data;
  },
};
