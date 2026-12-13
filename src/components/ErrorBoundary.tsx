import React from 'react';

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  private handleReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-4 md:p-6 shadow-sm border border-red-100 text-center">
            <h1 className="text-[22px] md:text-xl font-bold text-slate-900">
              অ্যাপ চালু হতে সমস্যা হয়েছে / App failed to load
            </h1>
            <p className="mt-2 text-[15px] md:text-sm text-slate-600 break-words">
              {this.state.error.message}
            </p>
            <button
              type="button"
              onClick={() => void this.handleReload()}
              className="mt-5 w-full min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386]"
            >
              রিলোড করুন / Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
