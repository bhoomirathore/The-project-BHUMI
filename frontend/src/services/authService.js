// Authentication Service
// Communicates via mock store or Backend /api/auth/* depending on environment mode.

import apiClient, { isMockMode } from '../api/client';
import mockStore from '../api/mock/store';

const SESSION_STORAGE_KEY = 'bhumi_session';

function saveSession(res) {
  const user = res?.data?.user || res?.user || res;
  const token = res?.data?.token || res?.token || null;
  const sessionObj = { ...user, ...(token ? { token } : {}) };
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionObj));
  return sessionObj;
}

export const authService = {
  async login(email, password) {
    if (isMockMode()) {
      const user = await mockStore.login(email, password);
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
      return user;
    }
    const res = await apiClient.post('/auth/login', { email, password });
    return saveSession(res);
  },

  async register({ name, email, phone, password }) {
    if (isMockMode()) {
      return await mockStore.register({ name, email, phone, password });
    }
    const res = await apiClient.post('/auth/signup', { name, email, phone, password });
    return saveSession(res);
  },

  async googleLogin(idToken) {
    const res = await apiClient.post('/auth/google', { idToken });
    return saveSession(res);
  },

  async getMe() {
    if (isMockMode()) {
      return this.getCurrentUser();
    }
    const res = await apiClient.get('/auth/me');
    const user = res?.data?.user || res?.user || res;
    const existing = this.getCurrentUser();
    const sessionObj = { ...user, ...(existing?.token ? { token: existing.token } : {}) };
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionObj));
    return sessionObj;
  },

  async forgotPassword(email) {
    return await apiClient.post('/auth/forgot-password', { email });
  },

  async resetPassword(token, newPassword) {
    return await apiClient.post('/auth/reset-password', { token, newPassword });
  },

  logout() {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  },

  getCurrentUser() {
    try {
      const item = sessionStorage.getItem(SESSION_STORAGE_KEY);
      return item ? JSON.parse(item) : null;
    } catch {
      return null;
    }
  },
};

export default authService;
