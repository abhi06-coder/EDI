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
    try {
      const res = await api.get(`/documents/${id}/file`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err: any) {
      if (err.response?.data instanceof Blob) {
        const text = await err.response.data.text();
        try {
          const parsed = JSON.parse(text);
          throw new Error(parsed.message || 'Unable to open document file');
        } catch (parseErr) {
          if (parseErr instanceof Error && parseErr.message !== 'Unable to open document file') {
            // Fall through if JSON.parse failed
          } else {
            throw parseErr;
          }
        }
      }
      throw err;
    }
  },

  async deleteDocument(id: string) {
    const res = await api.delete<ApiResponse<null>>(`/documents/${id}`);
    return res.data;
  },
};
