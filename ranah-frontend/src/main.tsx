import { Component, type ErrorInfo, type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Terjadi kesalahan tampilan.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[RANAH UI Error]', error, info);
  }

  async handleReset() {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // abaikan
    }
    window.location.reload();
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F7F2] p-6 text-[#223026]">
          <div className="max-w-md w-full bg-white border border-[#E6E2D8] rounded-3xl p-6 shadow-sm text-center space-y-3">
            <h1 className="text-lg font-bold text-[#354F3D]">RANAH perlu dimuat ulang sebentar</h1>
            <p className="text-xs text-[#607064]">{this.state.message}</p>
            <button
              onClick={() => this.handleReset()}
              className="px-4 py-2 rounded-xl bg-[#354F3D] text-white text-sm font-medium hover:bg-[#2a4031]"
            >
              Muat Ulang & Bersihkan Cache
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Daftarkan Service Worker PWA & pastikan selalu update versi terbaru
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
