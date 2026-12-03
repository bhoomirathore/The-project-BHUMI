// State Government HQ Service
// Communicates with Backend /api/hq/* for analytics, districts, registrars, and audit logs.

import apiClient from '../api/client';

export const hqService = {
  async getAnalytics() {
    const res = await apiClient.get('/hq/analytics');
    return res?.data || res;
  },

  async getDistricts() {
    const res = await apiClient.get('/hq/districts');
    return res?.data || res;
  },

  async createRegistrar(data) {
    const res = await apiClient.post('/hq/registrars', data);
    return res?.data || res;
  },

  async listRegistrars() {
    const res = await apiClient.get('/hq/registrars');
    return res?.data?.registrars || res?.data || [];
  },

  async getAuditLogs() {
    const res = await apiClient.get('/hq/audit-logs');
    return res?.data?.logs || res?.data || [];
  },
};

export default hqService;
