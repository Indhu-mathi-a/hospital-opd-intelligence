import { apiClient } from './apiClient';

export const patientService = {
  async getProfile(patientId, config = {}) {
    const { data } = await apiClient.get(`/api/v1/patients/${patientId}`, config);
    return data;
  },

  async updateProfile(patientId, payload, config = {}) {
    const { data } = await apiClient.patch(`/api/v1/patients/${patientId}`, payload, config);
    return data;
  },

  async getAppointmentHistory(patientId, config = {}) {
    const { data } = await apiClient.get(`/api/v1/patients/${patientId}/appointments`, config);
    return data;
  },
};
