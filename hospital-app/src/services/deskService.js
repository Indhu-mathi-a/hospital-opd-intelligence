import { apiClient } from './apiClient';

export const deskService = {
  async getDeskOverview({
    queueDate,
    departmentId,
    doctorId,
    statusFilter,
    search,
    signal,
  } = {}) {
    const params = {};
    if (queueDate) params.queue_date = queueDate;
    if (departmentId) params.department_id = departmentId;
    if (doctorId) params.doctor_id = doctorId;
    if (statusFilter && statusFilter !== 'ALL') params.status_filter = statusFilter;
    if (search && search.trim()) params.search = search.trim();
    const response = await apiClient.get('/api/v1/queue/desk', { params, signal });
    return response.data;
  },

  async getDoctorQueue(doctorId, { queueDate, signal } = {}) {
    const params = {};
    if (queueDate) params.queue_date = queueDate;
    const response = await apiClient.get(`/api/v1/queue/doctors/${doctorId}`, { params, signal });
    return response.data;
  },

  async callNextPatient(doctorId, { queueDate } = {}) {
    const params = {};
    if (queueDate) params.queue_date = queueDate;
    const response = await apiClient.post(`/api/v1/queue/doctors/${doctorId}/call-next`, null, {
      params,
    });
    return response.data;
  },

  async startConsultation(tokenId) {
    const response = await apiClient.post(`/api/v1/queue/tokens/${tokenId}/start`);
    return response.data;
  },

  async completeConsultation(tokenId) {
    const response = await apiClient.post(`/api/v1/queue/tokens/${tokenId}/complete`);
    return response.data;
  },

  async skipPatient(tokenId) {
    const response = await apiClient.post(`/api/v1/queue/tokens/${tokenId}/skip`);
    return response.data;
  },

  async recallPatient(tokenId) {
    const response = await apiClient.post(`/api/v1/queue/tokens/${tokenId}/recall`);
    return response.data;
  },

  async markNoShow(tokenId) {
    const response = await apiClient.post(`/api/v1/queue/tokens/${tokenId}/no-show`);
    return response.data;
  },

  async searchPatients({ q, signal } = {}) {
    const params = {};
    if (q && q.trim()) params.q = q.trim();
    const response = await apiClient.get('/api/v1/patients', { params, signal });
    return response.data;
  },

  async checkPatientDuplicates({ email, phone, fullName, dateOfBirth, signal } = {}) {
    const params = {};
    if (email) params.email = email;
    if (phone) params.phone = phone;
    if (fullName) params.full_name = fullName;
    if (dateOfBirth) params.date_of_birth = dateOfBirth;
    const response = await apiClient.get('/api/v1/patients/duplicates', { params, signal });
    return response.data;
  },

  async registerPatientByStaff(payload) {
    const response = await apiClient.post('/api/v1/patients', payload);
    return response.data;
  },

  async getPatientAppointments(patientId, { signal } = {}) {
    const response = await apiClient.get(`/api/v1/patients/${patientId}/appointments`, { signal });
    return response.data;
  },

  async getAvailableSlots({ doctorId, appointmentDate, signal }) {
    const response = await apiClient.get('/api/v1/appointments/slots', {
      params: { doctor_id: doctorId, appointment_date: appointmentDate },
      signal,
    });
    return response.data;
  },

  async createWalkIn(payload) {
    const response = await apiClient.post('/api/v1/appointments/walk-in', payload);
    return response.data;
  },

  async checkInAppointment(appointmentId, { checkInDate } = {}) {
    const body = checkInDate ? { check_in_date: checkInDate } : {};
    const response = await apiClient.post(`/api/v1/appointments/${appointmentId}/check-in`, body);
    return response.data;
  },

  async updateDoctorAvailability(doctorId, availabilityStatus) {
    const response = await apiClient.patch(`/api/v1/staffing/doctors/${doctorId}/availability`, {
      availability_status: availabilityStatus,
    });
    return response.data;
  },
};
