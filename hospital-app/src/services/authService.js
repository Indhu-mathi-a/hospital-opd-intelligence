import { apiClient } from './apiClient';
import { tokenStorage } from '../utils/storage';

export const STAFF_ROLES = ['ADMIN', 'RECEPTIONIST', 'DOCTOR'];

export const hospitalAuthService = {
  async loginStaff(credentials) {
    const { data } = await apiClient.post('/api/v1/auth/staff/login', credentials);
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
