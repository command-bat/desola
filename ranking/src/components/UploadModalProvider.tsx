'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import { UploadModal } from './UploadModal';

interface UploadModalContextValue {
  isOpen: boolean;
  openUploadModal: () => void;
  closeUploadModal: () => void;
}

const UploadModalContext = createContext<UploadModalContextValue>({
  isOpen: false,
  openUploadModal: () => {},
  closeUploadModal: () => {},
});

export function UploadModalProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  const openUploadModal = useCallback(() => setIsOpen(true), []);
  const closeUploadModal = useCallback(() => setIsOpen(false), []);

  return (
    <UploadModalContext.Provider value={{ isOpen, openUploadModal, closeUploadModal }}>
      {children}
      <UploadModal isOpen={isOpen} onClose={closeUploadModal} />
    </UploadModalContext.Provider>
  );
}

export function useUploadModal() {
  return useContext(UploadModalContext);
}
