import { createContext, useCallback, useEffect, useState } from 'react';
import { registerUnauthorizedHandler } from '../services/apiClient';
import { hospitalAuthService, STAFF_ROLES } from '../services/authService';
import { extractApiError } from '../utils/errorParser';

export const HospitalAuthContext = createContext(null);

export function HospitalAuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [authError, setAuthError] = useState('');

  const logout = useCallback(() => {
    hospitalAuthService.logout();
    setUser(null);
    setAuthError('');
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(logout);
    const existingToken = hospitalAuthService.getToken();
    if (!existingToken) {
      setInitializing(false);
      return;
    }

    let cancelled = false;
    hospitalAuthService
      .getCurrentUser()
      .then((profile) => {
        if (!cancelled) {
          if (!STAFF_ROLES.includes(profile.role)) {
            logout();
            setAuthError('Only Hospital Staff accounts are permitted in the Management Portal.');
          } else {
            setUser(profile);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const status = err?.response?.status;
          if (status === 401 || status === 403) {
            logout();
          } else {
            setAuthError(
              extractApiError(err, 'Unable to verify your staff session right now.')
            );
          }
        }
      })
      .finally(() => {
        if (!cancelled) {
          setInitializing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [logout]);

  const login = useCallback(async (credentials) => {
    setAuthError('');
    try {
      const authData = await hospitalAuthService.loginStaff(credentials);
      setUser({
        user_id: authData.user_id,
        email: authData.email,
        full_name: authData.full_name,
        role: authData.role,
        doctor_id: authData.doctor_id,
      });
      return authData;
    } catch (err) {
      const msg = extractApiError(err, 'Unable to sign in.');
      setAuthError(msg);
      throw err;
    }
  }, []);

  return (
    <HospitalAuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        initializing,
        authError,
        login,
        logout,
      }}
    >
      {children}
    </HospitalAuthContext.Provider>
  );
}
