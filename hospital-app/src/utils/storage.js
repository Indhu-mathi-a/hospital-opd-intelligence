const TOKEN_KEY = 'opd_hospital_access_token';

export const tokenStorage = {
  get() {
    try {
      return window.localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      if (token) {
        window.localStorage.setItem(TOKEN_KEY, token);
      }
    } catch {
      // Ignore storage quota/privacy mode errors cleanly
    }
  },
  clear() {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      // Ignore storage errors cleanly
    }
  },
};
