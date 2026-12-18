// Authentication Service
// Citizen login uses real Backend /api/auth/login; Registrar & HQ use MVP mock demo sessions.

import apiClient, { isMockMode } from '../api/client';
import mockStore from '../api/mock/store';

const SESSION_STORAGE_KEY = 'bhumi_session';

function saveSession(res, extra = {}) {
  const user = res?.data?.user || res?.user || res;
  const token = res?.data?.token || res?.token || null;
  const sessionObj = { ...user, ...(token ? { token } : {}), ...extra };
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionObj));
  return sessionObj;
}

export const authService = {
  async login(email, password, portal = 'citizen') {
    if (isMockMode() && (portal === 'registrar' || portal === 'hq')) {
      const expectedRole = portal === 'registrar' ? 'REGISTRAR' : 'GOVERNMENT_HQ';
      const user = await mockStore.login(email, password);
      if (user.role !== expectedRole) {
        const err = new Error('Invalid email or password.');
        err.status = 401;
        throw err;
      }
      return saveSession(user, { isMockDemo: true });
    }

    const res = await apiClient.post('/auth/login', { email, password });
    const sessionUser = saveSession(res);

    if (portal === 'registrar' && sessionUser?.role !== 'REGISTRAR') {
      this.logout();
      const err = new Error('This account does not have Registrar access.');
      err.status = 403;
      throw err;
    }
    if (portal === 'hq' && sessionUser?.role !== 'GOVERNMENT_HQ') {
      this.logout();
      const err = new Error('This account does not have Government HQ access.');
      err.status = 403;
      throw err;
    }
    return sessionUser;
  },

  async getMe() {
    const existing = this.getCurrentUser();
    if (existing?.isMockDemo || existing?.token?.startsWith('mock-token-')) {
      return existing;
    }

    const res = await apiClient.get('/auth/me');
    const user = res?.data?.user || res?.user || res;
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
