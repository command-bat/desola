'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { UploadModal } from '@/components/UploadModal';

export default function UploadPage() {
  const router = useRouter();

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <UploadModal
        isOpen
        onClose={() => router.push('/')}
        onUploaded={() => router.push('/')}
      />
    </div>
  );
}
