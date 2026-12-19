'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearCachedAuth,
  getCachedAuth,
  invalidateVideosCache,
  setCachedAuth,
} from '@/lib/client-cache';

export interface ClientUser {
  id: number;
  username: string;
  role: 'USER' | 'ADMIN';
  isBanned: boolean;
}

interface AuthContextValue {
  user: ClientUser | null;
  loading: boolean;
  refreshUser: (force?: boolean) => Promise<void>;
  setUser: (next: ClientUser | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<ClientUser | null>(null);
  const [loading, setLoading] = useState(true);

  const setUser = useCallback((next: ClientUser | null) => {
    setUserState(next);
    setCachedAuth(next);
  }, []);

  const refreshUser = useCallback(async (force = false) => {
    if (!force) {
      const cached = getCachedAuth();
      if (cached) {
        setUserState(cached.user);
        setLoading(false);
        return;
      }
    }

    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const nextUser: ClientUser | null = data.user ?? null;
        setUserState(nextUser);
        setCachedAuth(nextUser);
      } else {
        setUserState(null);
      }
    } catch {
      setUserState(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser(false);
  }, [refreshUser]);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUserState(null);
    clearCachedAuth();
    invalidateVideosCache();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, setUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }
  return ctx;
}
