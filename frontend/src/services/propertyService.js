// Property Service

import apiClient, { isMockMode } from '../api/client';
import mockStore from '../api/mock/store';

export const propertyService = {
  async getUserProperties(userId) {
    if (isMockMode()) {
      return await mockStore.getUserProperties(userId);
    }
    const res = await apiClient.get('/citizen/properties');
    return res?.data?.properties || [];
  },

  async getPropertyById(propertyId) {
    if (isMockMode()) {
      return await mockStore.getPropertyById(propertyId);
    }
    const properties = await this.getUserProperties();
    return properties.find((p) => p.propertyId === propertyId) || null;
  },
};

export default propertyService;
