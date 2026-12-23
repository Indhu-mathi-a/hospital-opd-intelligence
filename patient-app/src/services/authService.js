import { apiClient } from './apiClient';
import { tokenStorage } from '../utils/storage';

export const patientAuthService = {
  async login(credentials) {
    const { data } = await apiClient.post('/api/v1/auth/patient/login', credentials);
    if (data?.access_token) {
      tokenStorage.set(data.access_token);
    }
    return data;
  },

  async register(payload) {
    const { data } = await apiClient.post('/api/v1/auth/patient/register', payload);
    if (data?.access_token) {
      tokenStorage.set(data.access_token);
    }
    return data;
  },

  async getCurrentUser() {
    const { data } = await apiClient.get('/api/v1/auth/me');
    return data;
  },

  logout() {
    tokenStorage.clear();
  },

  getToken() {
    return tokenStorage.get();
  },
};
