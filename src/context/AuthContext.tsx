import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setAccessToken } from '../services/api';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  canClaimFirstAdmin: boolean;
  refreshSession: () => Promise<void>;
  login: (email: string, password: string) => Promise<User>;
  register: (fullName: string, email: string, password: string, phone: string) => Promise<User>;
  claimFirstAdmin: (fullName: string, email: string, password: string, phone: string) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (u: User | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [canClaimFirstAdmin, setCanClaimFirstAdmin] = useState(false);

  const refreshBootstrap = useCallback(async () => {
    try {
      const res = await api.get<{ canClaimFirstAdmin: boolean }>('/auth/admin-bootstrap');
      setCanClaimFirstAdmin(Boolean(res.data.canClaimFirstAdmin));
    } catch {
      setCanClaimFirstAdmin(false);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await api.get<{ user: User }>('/auth/me');
      setUser(res.data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
    await refreshBootstrap();
  }, [refreshBootstrap]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post<{ user: User; token: string }>('/auth/login', { email, password });
    setAccessToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const register = useCallback(async (fullName: string, email: string, password: string, phone: string) => {
    const res = await api.post<{ user: User; token: string }>('/auth/register', {
      fullName,
      email,
      password,
      phone,
    });
    setAccessToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const claimFirstAdmin = useCallback(
    async (fullName: string, email: string, password: string, phone: string) => {
      const res = await api.post<{ user: User; token: string }>('/auth/admin-bootstrap', {
        fullName,
        email,
        password,
        phone,
      });
      setAccessToken(res.data.token);
      setUser(res.data.user);
      setCanClaimFirstAdmin(false);
      return res.data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        canClaimFirstAdmin,
        refreshSession,
        login,
        register,
        claimFirstAdmin,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
