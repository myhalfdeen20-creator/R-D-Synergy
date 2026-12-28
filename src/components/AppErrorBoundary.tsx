import React from 'react';
import { recoverFromStaleChunk } from '../utils/chunkRecovery';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  declare readonly props: AppErrorBoundaryProps;
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Unhandled application error:', error, info.componentStack);
    void recoverFromStaleChunk(error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-rose-50 text-[#D9232E] flex items-center justify-center font-bold text-lg">
              !
            </div>
            <div className="space-y-1.5">
              <h1 className="text-base font-bold text-slate-900">
                Terjadi kendala saat menampilkan halaman
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Koneksi atau data sementara sedang terganggu. Muat ulang halaman untuk melanjutkan pekerjaan Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
