import { apiClient } from './apiClient';

export const healthService = {
  async checkHealth() {
    const { data } = await apiClient.get('/health');
    return data;
  },
};
