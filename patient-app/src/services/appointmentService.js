import { apiClient } from './apiClient';

export const appointmentService = {
  async getAvailableSlots(doctorId, appointmentDate, config = {}) {
    const { data } = await apiClient.get('/api/v1/appointments/slots', {
      ...config,
      params: {
        doctor_id: doctorId,
        appointment_date: appointmentDate,
      },
    });
    return Array.isArray(data) ? data : [];
  },

  async bookAppointment(payload, config = {}) {
    const { data } = await apiClient.post('/api/v1/appointments', payload, config);
    return data;
  },

  async cancelAppointment(appointmentId, reason = 'Cancelled by patient', config = {}) {
    const { data } = await apiClient.post(
      `/api/v1/appointments/${appointmentId}/cancel`,
      { reason },
      config
    );
    return data;
  },

  async getAppointmentNotifications(appointmentId, config = {}) {
    const { data } = await apiClient.get('/api/v1/notifications', {
      ...config,
      params: { appointment_id: appointmentId },
    });
    return Array.isArray(data) ? data : [];
  },

  async getToken(tokenId, config = {}) {
    const { data } = await apiClient.get(`/api/v1/queue/tokens/${tokenId}`, config);
    return data;
  },

  async getTokenWaitingTime(tokenId, config = {}) {
    const { data } = await apiClient.get(`/api/v1/queue/tokens/${tokenId}/waiting-time`, config);
    return data;
  },
};
