import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ loading: true, role: null });

  const refresh = useCallback(async () => {
    try {
      const me = await api('/auth/me');
      setSession({ loading: false, ...me });
    } catch {
      setSession({ loading: false, role: null });
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' });
    setSession({ loading: false, role: null });
  };

  return <AuthContext.Provider value={{ ...session, setSession, refresh, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
