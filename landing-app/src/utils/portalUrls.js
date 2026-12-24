/**
 * Resolves portal destination URLs seamlessly across:
 * 1. Explicit separate-site deployment env vars (VITE_PATIENT_PORTAL_URL / VITE_HOSPITAL_PORTAL_URL)
 * 2. Local multi-port Vite dev mode (5175 -> 5173 Patient, 5174 Hospital/Doctor)
 * 3. Unified single-site subpath deployment (/ -> /patient/ and /hospital/)
 */
function trimTrailingSlash(url) {
  return String(url || '').replace(/\/+$/, '');
}

function isLocalMultiPortDev() {
  if (typeof window === 'undefined') return import.meta.env.DEV;
  return Boolean(import.meta.env.DEV && window.location.port === '5175');
}

export function getPatientPortalBaseUrl() {
  const configured = import.meta.env.VITE_PATIENT_PORTAL_URL;
  if (configured && configured.trim()) {
    return trimTrailingSlash(configured.trim());
  }
  if (isLocalMultiPortDev()) {
    const protocol = typeof window !== 'undefined' ? window.location.protocol : 'http:';
    const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    return `${protocol}//${host}:5173`;
  }
  return '/patient';
}

export function getHospitalPortalBaseUrl() {
  const configured = import.meta.env.VITE_HOSPITAL_PORTAL_URL;
  if (configured && configured.trim()) {
    return trimTrailingSlash(configured.trim());
  }
  if (isLocalMultiPortDev()) {
    const protocol = typeof window !== 'undefined' ? window.location.protocol : 'http:';
    const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    return `${protocol}//${host}:5174`;
  }
  return '/hospital';
}

export function buildPortalUrl(baseUrl, subPath = '') {
  const cleanBase = trimTrailingSlash(baseUrl);
  const cleanSub = subPath ? (subPath.startsWith('/') ? subPath : `/${subPath}`) : '/';
  if (!cleanBase) return cleanSub;
  return `${cleanBase}${cleanSub}`;
}

function resolveApiBaseUrl() {
  const configured = trimTrailingSlash(import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000');
  if (typeof window !== 'undefined' && import.meta.env.DEV) {
    try {
      const parsed = new URL(configured);
      if (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') {
        parsed.hostname = window.location.hostname;
        return trimTrailingSlash(parsed.toString());
      }
    } catch {
      return configured;
    }
  }
  return configured;
}

export const API_BASE_URL = resolveApiBaseUrl();
