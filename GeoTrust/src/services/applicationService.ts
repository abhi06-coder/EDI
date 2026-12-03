import api from './api';
import { ApiResponse, Application, VerificationDecision, ApplicationStatus } from '../types';

export const applicationService = {
  async submitApplication(data: { propertyId: string; applicantRemarks?: string; documentIds?: string[] }) {
    const res = await api.post<ApiResponse<Application>>('/applications', data);
    return res.data;
  },

  async getApplications(status?: string, page = 1, limit = 10) {
    let url = `/applications?page=${page}&limit=${limit}`;
    if (status) url += `&status=${status}`;
    const res = await api.get<ApiResponse<Application[]>>(url);
    return res.data;
  },

  async getApplicationById(id: string) {
    const res = await api.get<ApiResponse<Application>>(`/applications/${id}`);
    return res.data;
  },

  async trackApplication(id: string) {
    const res = await api.get<ApiResponse<{
      applicationId: string;
      applicationNumber: string;
      propertyId: string;
      currentStatus: ApplicationStatus;
      history: { status: ApplicationStatus; date: string; remarks?: string }[];
    }>>(`/applications/${id}/status`);
    return res.data;
  },

  async resubmitApplication(id: string, data: { remarks?: string; documentIds?: string[] }) {
    const res = await api.post<ApiResponse<{ id: string; applicationNumber: string; status: ApplicationStatus }>>(
      `/applications/${id}/resubmit`,
      data
    );
    return res.data;
  },

  // Officer / Admin workflows
  async getOfficerApplications() {
    const res = await api.get<ApiResponse<Application[]>>('/officer/applications');
    return res.data;
  },

  async assignApplication(applicationId: string, officerId: string) {
    const res = await api.patch<ApiResponse<{ applicationId: string; assignedOfficerId: string }>>(
      `/officer/applications/${applicationId}/assign`,
      { officerId }
    );
    return res.data;
  },

  async submitReview(applicationId: string, data: { decision: VerificationDecision; remarks: string }) {
    const res = await api.post<ApiResponse<{ applicationId: string; decision: VerificationDecision; newStatus: ApplicationStatus }>>(
      `/officer/applications/${applicationId}/review`,
      data
    );
    return res.data;
  },

  async updateStatus(applicationId: string, data: { status: ApplicationStatus; remarks?: string }) {
    const res = await api.patch<ApiResponse<{ applicationId: string; status: ApplicationStatus }>>(
      `/officer/applications/${applicationId}/status`,
      data
    );
    return res.data;
  },
};
