import api from './api';
import { ApiResponse, Role, User } from '../types';

export const authService = {
  async register(data: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    role?: 'USER' | 'VERIFICATION_OFFICER';
    assignedRegion?: string;
  }) {
    const res = await api.post<ApiResponse<User>>('/auth/register', data);
    return res.data;
  },

  async login(data: { email: string; password: string; expectedRole?: Role }) {
    const res = await api.post<ApiResponse<{ user: User; accessToken: string }>>('/auth/login', data);
    return res.data;
  },

  async logout() {
    try {
      await api.post('/auth/logout');
    } finally {
      localStorage.removeItem('geotrust_token');
      localStorage.removeItem('geotrust_user');
    }
  },

  async getMe() {
    const res = await api.get<ApiResponse<User>>('/auth/me');
    return res.data;
  },

  async updateMyProfile(data: {
    fullName?: string;
    phone?: string | null;
    assignedRegion?: string | null;
    designation?: string | null;
    employeeBadgeId?: string | null;
    officeAddress?: string | null;
  }) {
    const res = await api.patch<ApiResponse<User>>('/auth/me', data);
    return res.data;
  },
};
