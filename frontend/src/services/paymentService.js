// Payment Service
// Communicates with Backend /api/payments/* for government royalty orders & receipts.

import apiClient, { isMockMode } from '../api/client';
import mockStore from '../api/mock/store';

export const paymentService = {
  async createOrder(appointmentId, payload = {}) {
    const res = await apiClient.post('/payments/create-order', {
      appointmentId,
      ...payload,
    });
    return res?.data || res;
  },

  async verifyPayment(payload) {
    const res = await apiClient.post('/payments/verify', payload);
    return res?.data || res;
  },

  async getReceipt(appointmentId) {
    const res = await apiClient.get(`/payments/${encodeURIComponent(appointmentId)}`);
    return res?.data || res;
  },

  async triggerMockPayment(applicationId, targetStatus = 'SUCCESSFUL') {
    if (isMockMode()) {
      return await mockStore.triggerPayment(applicationId, targetStatus);
    }
    return await this.createOrder(applicationId, { targetStatus });
  },
};

export default paymentService;
