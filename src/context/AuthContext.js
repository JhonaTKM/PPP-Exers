import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setAuthToken, setUnauthorizedHandler } from '../api/client';
import { clearSession, loadSession, saveSession } from '../api/sessionStorage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [restoring, setRestoring] = useState(true);

  const applySession = useCallback(async (next) => {
    setAuthToken(next?.token || null);
    setSession(next);
    if (next) await saveSession(next);
    else await clearSession();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await loadSession();
      if (saved?.token) {
        setAuthToken(saved.token);
        if (!cancelled) setSession(saved);
        try {
          const user = await api.me();
          if (!cancelled) await applySession({ token: saved.token, user });
        } catch (e) {
          if (e.status === 401 && !cancelled) await applySession(null);
        }
      }
      if (!cancelled) setRestoring(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [applySession]);

  useEffect(() => {
    setUnauthorizedHandler(() => applySession(null));
    return () => setUnauthorizedHandler(null);
  }, [applySession]);

  const login = useCallback(
    async (username, password) => {
      const res = await api.login(username, password);
      await applySession(res);
      return res.user;
    },
    [applySession]
  );

  const register = useCallback(
    async (data) => {
      const res = await api.register(data);
      await applySession(res);
      return res.user;
    },
    [applySession]
  );

  const logout = useCallback(() => applySession(null), [applySession]);

  const updateUser = useCallback(
    (user) => {
      setSession((prev) => {
        if (!prev) return prev;
        const next = { ...prev, user };
        saveSession(next);
        return next;
      });
    },
    []
  );

  const value = useMemo(
    () => ({ user: session?.user || null, restoring, login, register, logout, updateUser }),
    [session, restoring, login, register, logout, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}

export function fullName(user) {
  if (!user) return '';
  return [user.nombres, user.apellidos].filter(Boolean).join(' ') || user.username;
}
