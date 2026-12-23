import { apiClient } from './apiClient';

export const discoveryService = {
  async getActiveDepartments({ activeOnly = true, signal, ...rest } = {}) {
    const { data } = await apiClient.get('/api/v1/admin/departments', {
      ...rest,
      signal,
      params: { active_only: activeOnly },
    });
    return Array.isArray(data) ? data : [];
  },

  async getActiveDoctors({ departmentId = '', activeOnly = true, signal } = {}) {
    const params = { active_only: activeOnly };
    if (departmentId) {
      params.department_id = departmentId;
    }
    const { data } = await apiClient.get('/api/v1/admin/doctors', {
      signal,
      params,
    });
    return Array.isArray(data) ? data : [];
  },

  async getDoctorShifts(doctorId, config = {}) {
    const { data } = await apiClient.get('/api/v1/staffing/shifts', {
      ...config,
      params: { doctor_id: doctorId },
    });
    return Array.isArray(data) ? data : [];
  },
};
