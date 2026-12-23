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
  if (error.message === 'Network Error') {
    return 'Unable to reach the Hospital OPD backend server. Please verify it is running.';
  }
  return error.message || fallback;
}
