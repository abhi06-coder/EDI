import api from './api';
import { ApiResponse, DocumentItem, DocumentType } from '../types';

export const documentService = {
  async uploadDocument(file: File, documentType: DocumentType, propertyId?: string) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', documentType);
    if (propertyId) {
      formData.append('propertyId', propertyId);
    }

    const res = await api.post<ApiResponse<DocumentItem>>('/documents', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return res.data;
  },

  async getDocument(id: string) {
    const res = await api.get<ApiResponse<DocumentItem>>(`/documents/${id}`);
    return res.data;
  },

  async openDocument(id: string) {
    const res = await api.get(`/documents/${id}/file`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },

  async deleteDocument(id: string) {
    const res = await api.delete<ApiResponse<null>>(`/documents/${id}`);
    return res.data;
  },
};
