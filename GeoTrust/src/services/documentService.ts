import api from './api';
import {
  ApiResponse,
  DocumentIntegrityResult,
  DocumentItem,
  DocumentType,
} from '../types';

export const documentService = {
  async uploadDocument(
    file: File,
    documentType: DocumentType,
    propertyId?: string,
    customLabel?: string,
    note?: string
  ) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', documentType);
    if (propertyId) {
      formData.append('propertyId', propertyId);
    }
    if (customLabel && customLabel.trim()) {
      formData.append('customLabel', customLabel.trim());
    }
    if (note && note.trim()) {
      formData.append('note', note.trim());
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

  async fetchDocumentBlob(id: string): Promise<{ blob: Blob; contentType: string }> {
    try {
      const res = await api.get(`/documents/${id}/view`, {
        responseType: 'blob',
      });
      const contentType =
        res.headers['content-type'] ||
        res.data?.type ||
        'application/pdf';
      const blob = new Blob([res.data], { type: contentType });
      return { blob, contentType };
    } catch (err: any) {
      const status = err?.response?.status;
      let message = err?.message || 'Unable to load document file';

      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) {
            message = parsed.message;
          }
        } catch {
          // Keep fallback message
        }
      } else if (err?.response?.data?.message) {
        message = err.response.data.message;
      }

      console.error(
        `[documentService.fetchDocumentBlob] Failed${
          status ? ` (HTTP ${status})` : ''
        }: ${message}`,
        err
      );
      throw new Error(message);
    }
  },

  async openDocument(id: string) {
    const { blob } = await this.fetchDocumentBlob(id);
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

  async verifyIntegrity(id: string) {
    const res = await api.get<ApiResponse<DocumentIntegrityResult>>(
      `/documents/${id}/verify-integrity`
    );
    return res.data;
  },
};
