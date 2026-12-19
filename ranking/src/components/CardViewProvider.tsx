'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const COMPACT_PREF_KEY = 'desola:v1:ui:compact';

export type CardViewMode = 'expanded' | 'compact';

interface CardViewContextValue {
  isCompactDefault: boolean;
  syncVersion: number;
  setCardViewMode: (mode: CardViewMode) => void;
  toggleCardViewMode: () => void;
}

const CardViewContext = createContext<CardViewContextValue>({
  isCompactDefault: false,
  syncVersion: 0,
  setCardViewMode: () => {},
  toggleCardViewMode: () => {},
});

export function CardViewProvider({ children }: { children: React.ReactNode }) {
  const [isCompactDefault, setIsCompactDefault] = useState(false);
  const [syncVersion, setSyncVersion] = useState(0);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(COMPACT_PREF_KEY) === '1') {
        setIsCompactDefault(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setCardViewMode = useCallback((mode: CardViewMode) => {
    const next = mode === 'compact';
    setIsCompactDefault(next);
    setSyncVersion((v) => v + 1);
    try {
      window.localStorage.setItem(COMPACT_PREF_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleCardViewMode = useCallback(() => {
    setIsCompactDefault((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COMPACT_PREF_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    setSyncVersion((v) => v + 1);
  }, []);

  return (
    <CardViewContext.Provider
      value={{
        isCompactDefault,
        syncVersion,
        setCardViewMode,
        toggleCardViewMode,
      }}
    >
      {children}
    </CardViewContext.Provider>
  );
}

export function useCardView() {
  return useContext(CardViewContext);
}
