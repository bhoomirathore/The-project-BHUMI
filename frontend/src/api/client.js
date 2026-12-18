// API Client fetch wrapper
// Attaches auth session token and normalizes responses and errors

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export const isMockMode = () => {
  // Default is mock mode unless explicitly set to false
  return import.meta.env.VITE_USE_MOCK !== 'false';
};

const getAuthToken = () => {
  try {
    const session = sessionStorage.getItem('bhumi_session');
    if (session) {
      const parsed = JSON.parse(session);
      return parsed?.token || null;
    }
  } catch {
    return null;
  }
  return null;
};

async function request(endpoint, options = {}) {
  const token = getAuthToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs || 20000);

  const config = {
    ...options,
    headers,
    signal: options.signal || controller.signal,
  };

  const url = `${BASE_URL}${endpoint}`;

  try {
    const response = await fetch(url, config);
    clearTimeout(timeoutId);

    let data;
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    if (!response.ok) {
      if (response.status === 401) {
        sessionStorage.removeItem('bhumi_session');
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/auth/login')) {
          const isAuthority = window.location.pathname.startsWith('/authority');
          const isGov = window.location.pathname.startsWith('/government');
          const portalParam = isAuthority ? '?portal=registrar' : isGov ? '?portal=government' : '?portal=citizen';
          window.location.replace(`/auth/login${portalParam}`);
        }
      }
      const errorMessage =
        (typeof data === 'object' && data?.message) ||
        (typeof data === 'string' && data) ||
        `HTTP Error ${response.status}`;
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Request timed out. Please check if the backend server is running.');
      timeoutErr.status = 408;
      throw timeoutErr;
    }
    if (!err.status) {
      err.status = 500;
    }
    throw err;
  }
}

export const apiClient = {
  get: (endpoint, options) => request(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) =>
    request(endpoint, { ...options, method: 'POST', body: JSON.stringify(body) }),
  postForm: (endpoint, formData, options) =>
    request(endpoint, { ...options, method: 'POST', body: formData }),
  put: (endpoint, body, options) =>
    request(endpoint, { ...options, method: 'PUT', body: JSON.stringify(body) }),
  patch: (endpoint, body, options) =>
    request(endpoint, { ...options, method: 'PATCH', body: JSON.stringify(body) }),
  delete: (endpoint, options) => request(endpoint, { ...options, method: 'DELETE' }),
};

export default apiClient;
