import { useContext } from 'react';
import { HospitalAuthContext } from '../contexts/HospitalAuthContext';

export function useAuth() {
  const ctx = useContext(HospitalAuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within a HospitalAuthProvider');
  }
  return ctx;
}
