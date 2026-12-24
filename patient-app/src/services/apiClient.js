import axios from 'axios';
import { tokenStorage } from '../utils/storage';

function resolveApiBaseUrl() {
  const configured = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
  if (typeof window !== 'undefined' && import.meta.env.DEV) {
    try {
      const parsed = new URL(configured);
      if (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') {
        parsed.hostname = window.location.hostname;
        return parsed.toString().replace(/\/$/, '');
      }
    } catch {
      return configured;
    }
  }
  return configured;
}

const API_BASE_URL = resolveApiBaseUrl();

let unauthorizedHandler = null;

export function registerUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 35000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url || '';
    const isAuthCredentialAttempt =
      requestUrl.includes('/api/v1/auth/patient/login') ||
      requestUrl.includes('/api/v1/auth/patient/register');

    if (
      error.response?.status === 401 &&
      !isAuthCredentialAttempt &&
      typeof unauthorizedHandler === 'function'
    ) {
      unauthorizedHandler();
    }
    return Promise.reject(error);
  }
);

export { API_BASE_URL };
