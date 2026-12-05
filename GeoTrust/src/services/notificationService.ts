import api from './api';
import { ApiResponse, NotificationItem } from '../types';

export const notificationService = {
  async getNotifications(): Promise<ApiResponse<NotificationItem[]>> {
    const res = await api.get('/notifications');
    return res.data;
  },

  async markAsRead(id: string): Promise<ApiResponse<void>> {
    const res = await api.patch(`/notifications/${id}/read`);
    return res.data;
  },

  async markAllAsRead(): Promise<ApiResponse<void>> {
    const res = await api.patch('/notifications/read-all');
    return res.data;
  },
};
