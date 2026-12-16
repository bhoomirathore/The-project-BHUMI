// Authentication Service
// Communicates directly with Backend /api/auth/* (login-only).

import apiClient from '../api/client';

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
    const res = await apiClient.post('/auth/login', { email, password });
    return saveSession(res);
  },

  async getMe() {
    const res = await apiClient.get('/auth/me');
    const user = res?.data?.user || res?.user || res;
    const existing = this.getCurrentUser();
    const sessionObj = { ...user, ...(existing?.token ? { token: existing.token } : {}) };
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionObj));
    return sessionObj;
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
