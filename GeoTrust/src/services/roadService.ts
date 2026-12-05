import api from './api';
import {
  ApiResponse,
  CorridorAnalysisResult,
  RoadCorridor,
  RoadStatus,
  RoadType,
  RoadWaypoint,
} from '../types';

export const roadService = {
  async analyzeCorridor(payload: {
    centerline: RoadWaypoint[];
    widthMeters: number;
  }): Promise<ApiResponse<CorridorAnalysisResult>> {
    const res = await api.post('/roads/analyze', payload);
    return res.data;
  },

  async createCorridor(payload: {
    name: string;
    roadCode?: string;
    roadType: RoadType;
    widthMeters: number;
    centerline: RoadWaypoint[];
    status?: RoadStatus;
    notifyOwners?: boolean;
  }): Promise<
    ApiResponse<{
      corridor: RoadCorridor;
      analysis: CorridorAnalysisResult;
    }>
  > {
    const res = await api.post('/roads', payload);
    return res.data;
  },

  async getCorridors(): Promise<ApiResponse<RoadCorridor[]>> {
    const res = await api.get('/roads');
    return res.data;
  },

  async getCorridorById(id: string): Promise<
    ApiResponse<{
      corridor: RoadCorridor;
      analysis: CorridorAnalysisResult;
    }>
  > {
    const res = await api.get(`/roads/${id}`);
    return res.data;
  },

  async deleteCorridor(id: string): Promise<ApiResponse<void>> {
    const res = await api.delete(`/roads/${id}`);
    return res.data;
  },
};
