import { createContext, useCallback, useEffect, useState } from 'react';
import { registerUnauthorizedHandler } from '../services/apiClient';
import { patientAuthService } from '../services/authService';
import { extractApiError } from '../utils/errorParser';

export const PatientAuthContext = createContext(null);

export function PatientAuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [authError, setAuthError] = useState('');

  const logout = useCallback(() => {
    patientAuthService.logout();
    setUser(null);
    setAuthError('');
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(logout);
    const existingToken = patientAuthService.getToken();
    if (!existingToken) {
      setInitializing(false);
      return;
    }

    let cancelled = false;
    patientAuthService
      .getCurrentUser()
      .then((profile) => {
        if (!cancelled) {
          if (profile.role !== 'PATIENT') {
            logout();
            setAuthError('Only Patient accounts are permitted in the Patient Portal.');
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
            setAuthError(extractApiError(err, 'Unable to verify your patient session right now.'));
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
      const authData = await patientAuthService.login(credentials);
      setUser({
        user_id: authData.user_id,
        email: authData.email,
        full_name: authData.full_name,
        role: authData.role,
        patient_id: authData.patient_id,
      });
      return authData;
    } catch (err) {
      const msg = extractApiError(err, 'Unable to sign in.');
      setAuthError(msg);
      throw err;
    }
  }, []);

  const register = useCallback(async (payload) => {
    setAuthError('');
    try {
      const authData = await patientAuthService.register(payload);
      setUser({
        user_id: authData.user_id,
        email: authData.email,
        full_name: authData.full_name,
        role: authData.role,
        patient_id: authData.patient_id,
      });
      return authData;
    } catch (err) {
      const msg = extractApiError(err, 'Unable to register account.');
      setAuthError(msg);
      throw err;
    }
  }, []);

  return (
    <PatientAuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        initializing,
        authError,
        login,
        register,
        logout,
      }}
    >
      {children}
    </PatientAuthContext.Provider>
  );
}
