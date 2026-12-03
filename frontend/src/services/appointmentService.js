// Appointment Service

import apiClient, { isMockMode } from '../api/client';
import mockStore from '../api/mock/store';
import { getSROOffices, getSROOfficesByDistrict } from '../api/mock/locations';

export const appointmentService = {
  getOffices() {
    return getSROOffices();
  },

  getOfficesByDistrict(district) {
    return getSROOfficesByDistrict(district);
  },

  async bookAppointment(applicationId, { office, date, slot, ...rest }) {
    if (isMockMode()) {
      return await mockStore.bookAppointment(applicationId, { office, date, slot });
    }
    const res = await apiClient.post('/citizen/appointments', {
      propertyId: rest.propertyId || applicationId,
      office,
      date,
      slot,
      ...rest,
    });
    return res?.data?.appointment || res;
  },

  async createAppointment(data) {
    if (isMockMode()) {
      return await mockStore.createAppointment(data);
    }
    const res = await apiClient.post('/citizen/appointments', data);
    return res?.data?.appointment || res;
  },

  async getUserAppointments(userId) {
    if (isMockMode()) {
      return await mockStore.getUserAppointments(userId);
    }
    const res = await apiClient.get('/citizen/appointments');
    return res?.data?.appointments || [];
  },

  async getAppointmentById(appointmentId) {
    if (isMockMode()) {
      return null;
    }
    const res = await apiClient.get(`/citizen/appointments/${encodeURIComponent(appointmentId)}`);
    return res?.data?.appointment || null;
  },

  async getSlotAvailability(office, date) {
    return mockStore.getSlotAvailability(office, date);
  },
};

export default appointmentService;
