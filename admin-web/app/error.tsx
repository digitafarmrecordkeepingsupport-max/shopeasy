'use client';

import React, { useEffect } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

export default function AdminErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Admin Portal runtime error:', error);
    // Recover automatically from stale chunk loads after a new Vercel deployment
    if (
      error?.name === 'ChunkLoadError' ||
      error?.message?.includes('Loading chunk') ||
      error?.message?.includes('Failed to fetch dynamically imported module')
    ) {
      window.location.reload();
    }
  }, [error]);

  return (
    <div className="min-h-screen bg-[#F8F6FD] flex items-center justify-center p-6">
      <div className="bg-white rounded-3xl p-8 max-w-md w-full border border-[#EAE6F3] shadow-xl text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 text-[#D97706] flex items-center justify-center mx-auto">
          <AlertTriangle size={28} />
        </div>
        <h2 className="text-xl font-black text-[#171428]">Refreshing Admin Session</h2>
        <p className="text-xs text-[#77738A] leading-relaxed">
          A new deployment update or temporary browser state was detected. Reload the page to load the latest ShopEasy Admin version.
        </p>
        <div className="flex items-center justify-center space-x-3 pt-2">
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-xl bg-[#6515D5] hover:bg-[#520FB3] text-white text-xs font-bold shadow-md flex items-center space-x-2 transition"
          >
            <RefreshCw size={14} />
            <span>Reload Page</span>
          </button>
          <button
            onClick={() => reset()}
            className="px-4 py-2.5 rounded-xl border border-[#EAE6F3] text-xs font-bold text-[#77738A] hover:bg-gray-50 transition"
          >
            Try Again
          </button>
        </div>
      </div>
    </div>
  );
}
