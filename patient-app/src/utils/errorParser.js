import { API_BASE_URL } from '../services/apiClient';

export function extractApiError(error, fallback = 'An unexpected error occurred.') {
  if (!error) return fallback;
  const detail = error.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((item) => item.msg || String(item)).join('; ');
  }
  if (detail && typeof detail === 'object' && detail.message) {
    return detail.message;
  }
  if (error.message === 'Network Error' || (!error.response && error.request)) {
    const isHttpsPage =
      typeof window !== 'undefined' && window.location.protocol === 'https:';
    const isLocalTarget = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(API_BASE_URL);
    if (import.meta.env.PROD && isHttpsPage && isLocalTarget) {
      return 'Backend API URL (VITE_API_BASE_URL) is not configured for this deployed site. Deploy the FastAPI backend to HTTPS and set VITE_API_BASE_URL in Netlify.';
    }
    return 'Unable to reach the Hospital OPD backend server. Please verify it is running.';
  }
  return error.message || fallback;
}
