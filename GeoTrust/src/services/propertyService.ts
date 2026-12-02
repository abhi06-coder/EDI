import api from './api';
import { ApiResponse, Property } from '../types';

export const propertyService = {
  async getProperties(page = 1, limit = 10) {
    const res = await api.get<ApiResponse<Property[]>>(`/properties?page=${page}&limit=${limit}`);
    return res.data;
  },

  async getPropertyById(id: string) {
    const res = await api.get<ApiResponse<Property>>(`/properties/${id}`);
    return res.data;
  },

  async createProperty(data: Partial<Property>) {
    const res = await api.post<ApiResponse<Property>>('/properties', data);
    return res.data;
  },

  async updateProperty(id: string, data: Partial<Property>) {
    const res = await api.patch<ApiResponse<Property>>(`/properties/${id}`, data);
    return res.data;
  },

  async deleteProperty(id: string) {
    const res = await api.delete<ApiResponse<null>>(`/properties/${id}`);
    return res.data;
  },
};
