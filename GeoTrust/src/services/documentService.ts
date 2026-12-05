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
      const contentType =
        res.headers['content-type'] || res.data?.type || 'application/octet-stream';
      const blob = new Blob([res.data], { type: contentType });
      const url = URL.createObjectURL(blob);

      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      if (!opened) {
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
      }

      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err: any) {
      const status = err?.response?.status;
      let message = err?.message || 'Unable to open document file';

      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) {
            message = parsed.message;
          }
        } catch {
          // Keep fallback error message if response blob is not JSON
        }
      } else if (err?.response?.data?.message) {
        message = err.response.data.message;
      }

      console.error(
        `[documentService.openDocument] Failed${status ? ` (HTTP ${status})` : ''}: ${message}`,
        err
      );
      throw new Error(message);
    }
  },

  async deleteDocument(id: string) {
    const res = await api.delete<ApiResponse<null>>(`/documents/${id}`);
    return res.data;
  },

  async reviewDocument(
    id: string,
    reviewStatus: 'ACCEPTED' | 'REJECTED' | 'UNDER_REVIEW',
    reviewRemarks?: string
  ) {
    const res = await api.patch<ApiResponse<DocumentItem>>(
      `/documents/${id}/review`,
      { reviewStatus, reviewRemarks }
    );
    return res.data;
  },
};
