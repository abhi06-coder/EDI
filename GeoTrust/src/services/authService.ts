import api from './api';
import { ApiResponse, User } from '../types';

export const authService = {
  async register(data: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    role?: 'USER' | 'VERIFICATION_OFFICER';
  }) {
    const res = await api.post<ApiResponse<User>>('/auth/register', data);
    return res.data;
  },

  async login(data: { email: string; password: string }) {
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
};
