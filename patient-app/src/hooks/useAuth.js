import { useContext } from 'react';
import { PatientAuthContext } from '../contexts/PatientAuthContext';

export function useAuth() {
  const ctx = useContext(PatientAuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within a PatientAuthProvider');
  }
  return ctx;
}
