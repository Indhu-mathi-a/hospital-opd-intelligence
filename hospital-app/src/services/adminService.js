import { apiClient } from './apiClient';

export const adminService = {
  async listDepartments({ activeOnly = false, signal } = {}) {
    const { data } = await apiClient.get('/api/v1/admin/departments', {
      signal,
      params: { active_only: activeOnly },
    });
    return Array.isArray(data) ? data : [];
  },

  async createDepartment(payload) {
    const { data } = await apiClient.post('/api/v1/admin/departments', payload);
    return data;
  },

  async updateDepartment(departmentId, payload) {
    const { data } = await apiClient.patch(`/api/v1/admin/departments/${departmentId}`, payload);
    return data;
  },

  async listDoctors({ activeOnly = false, departmentId, signal } = {}) {
    const params = { active_only: activeOnly };
    if (departmentId) params.department_id = departmentId;
    const { data } = await apiClient.get('/api/v1/admin/doctors', { signal, params });
    return Array.isArray(data) ? data : [];
  },

  async createDoctor(payload) {
    const { data } = await apiClient.post('/api/v1/admin/doctors', payload);
    return data;
  },

  async updateDoctor(doctorId, payload) {
    const { data } = await apiClient.patch(`/api/v1/admin/doctors/${doctorId}`, payload);
    return data;
  },

  async listStaff(config = {}) {
    const { data } = await apiClient.get('/api/v1/admin/staff', config);
    return Array.isArray(data) ? data : [];
  },

  async createStaff(payload) {
    const { data } = await apiClient.post('/api/v1/admin/staff', payload);
    return data;
  },

  async updateStaff(staffId, payload) {
    const { data } = await apiClient.patch(`/api/v1/admin/staff/${staffId}`, payload);
    return data;
  },

  async updateStaffStatus(staffId, isActive) {
    const { data } = await apiClient.patch(`/api/v1/admin/staff/${staffId}/status`, {
      is_active: isActive,
    });
    return data;
  },

  // --- Shift, Leave & Delay Management ---

  async listShifts({ doctorId, signal } = {}) {
    const params = {};
    if (doctorId) params.doctor_id = doctorId;
    const { data } = await apiClient.get('/api/v1/staffing/shifts', { signal, params });
    return Array.isArray(data) ? data : [];
  },

  async createShift(payload) {
    const { data } = await apiClient.post('/api/v1/staffing/shifts', payload);
    return data;
  },

  async updateShift(shiftId, payload) {
    const { data } = await apiClient.patch(`/api/v1/staffing/shifts/${shiftId}`, payload);
    return data;
  },

  async recordLeave(payload) {
    const { data } = await apiClient.post('/api/v1/staffing/leaves', payload);
    return data;
  },

  async cancelLeave(shiftId) {
    const { data } = await apiClient.post(`/api/v1/staffing/leaves/${shiftId}/cancel`);
    return data;
  },

  async reportDelay(payload) {
    const { data } = await apiClient.post('/api/v1/staffing/delays', payload);
    return data;
  },

  async listDelayHistory({ doctorId, queueDate, signal } = {}) {
    const params = {};
    if (doctorId) params.doctor_id = doctorId;
    if (queueDate) params.queue_date = queueDate;
    const { data } = await apiClient.get('/api/v1/staffing/delays', { signal, params });
    return Array.isArray(data) ? data : [];
  },

  async listScheduleChanges({ status, signal } = {}) {
    const params = {};
    if (status) params.status = status;
    const { data } = await apiClient.get('/api/v1/schedule-changes', { signal, params });
    return Array.isArray(data) ? data : [];
  },

  async reviewScheduleChange(changeId, payload) {
    const { data } = await apiClient.post(`/api/v1/schedule-changes/${changeId}/review`, payload);
    return data;
  },

  async getOperationalReport({ reportDate, signal } = {}) {
    const params = reportDate ? { report_date: reportDate } : {};
    const { data } = await apiClient.get('/api/v1/reports/operational', { signal, params });
    return data;
  },

  async getDashboardOverview({ overviewDate, signal } = {}) {
    const params = overviewDate ? { overview_date: overviewDate } : {};
    const { data } = await apiClient.get('/api/v1/reports/dashboard-overview', { signal, params });
    return data;
  },
};
