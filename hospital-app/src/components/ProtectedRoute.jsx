import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { LoadingSpinner } from './LoadingSpinner';

function resolveLoginPathForRoute(pathname) {
  if (pathname?.startsWith('/doctor')) return '/login?role=doctor';
  if (pathname?.startsWith('/reception')) return '/login?role=receptionist';
  if (pathname?.startsWith('/admin')) return '/login?role=admin';
  return '/login';
}

export function ProtectedRoute({ children, allowedRoles }) {
  const { isAuthenticated, user, initializing } = useAuth();
  const location = useLocation();

  if (initializing) {
    return <LoadingSpinner label="Verifying staff session..." />;
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to={resolveLoginPathForRoute(location.pathname)}
        replace
        state={{ from: location }}
      />
    );
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace state={{ from: location }} />;
  }

  return children;
}
