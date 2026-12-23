import { useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';
import { X } from 'lucide-react';
import { cn } from '@/shared/ui';
import { isAdminModeEnabled } from '@/registry/game-config';
import { AdminPage } from '@/app/pages/AdminPage';
import { BrowseRoomsPage } from '@/app/pages/BrowseRoomsPage';
import { HomePage } from '@/app/pages/HomePage';
import { RoomPage } from '@/app/pages/RoomPage';
import {
  applyThemeToDocument,
  useAppStore,
} from '@/app/store/useAppStore';

function GlobalToast() {
  const toast = useAppStore((state) => state.toast);
  const clearToast = useAppStore((state) => state.clearToast);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      clearToast();
    }, 4_000);
    return () => clearTimeout(timer);
  }, [toast, clearToast]);

  if (!toast) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'fixed bottom-4 left-1/2 z-50 flex w-[min(420px,calc(100vw-24px))] -translate-x-1/2 items-center justify-between gap-3 rounded-lg border-2 border-border px-4 py-3 text-sm font-bold shadow-brutal',
        toast.tone === 'danger' && 'bg-danger text-danger-ink',
        toast.tone === 'warning' && 'bg-warning text-primary-ink',
        toast.tone === 'success' && 'bg-success text-primary-ink',
        toast.tone === 'info' && 'bg-surface text-ink'
      )}
    >
      <span className="min-w-0 break-words">{toast.message}</span>
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={clearToast}
        className="shrink-0 rounded border border-border p-1 cursor-pointer"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function App() {
  const themeId = useAppStore((state) => state.themeId);
  const adminEnabled = isAdminModeEnabled();

  useEffect(() => {
    applyThemeToDocument(themeId);
  }, [themeId]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/rooms" element={<BrowseRoomsPage />} />
        <Route path="/room/:code" element={<RoomPage />} />
        {adminEnabled ? <Route path="/admin" element={<AdminPage />} /> : null}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <GlobalToast />
    </BrowserRouter>
  );
}

export default App;
