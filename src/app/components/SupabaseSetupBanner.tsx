import { Info } from 'lucide-react';
import { BrutalBadge, BrutalCard } from '@/shared/ui';
import { isSupabaseConfigured } from '@/platform/supabase/client';

export interface SupabaseSetupBannerProps {
  configured?: boolean;
}

export function SupabaseSetupBanner({
  configured = isSupabaseConfigured(),
}: SupabaseSetupBannerProps) {
  if (configured) {
    return null;
  }

  return (
    <BrutalCard
      variant="alt"
      elevation="sm"
      role="status"
      className="p-4 border-border"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-md border-2 border-border bg-warning text-primary-ink">
            <Info className="h-4 w-4" aria-hidden="true" />
          </span>
          <BrutalBadge tone="warning">Chế độ Local</BrutalBadge>
        </div>
        <div className="text-sm text-ink leading-relaxed">
          <p className="font-bold">
            Chưa kết nối Supabase (chưa có <code className="font-mono text-xs">.env.local</code>)
          </p>
          <p className="mt-1 text-ink-muted">
            Bạn vẫn có thể xem giao diện, đổi 4 chủ đề màu và chọn hồ sơ người chơi. Để tạo hoặc vào phòng trực tuyến, hãy sao chép{' '}
            <code className="rounded border border-border bg-surface px-1 py-0.5 font-mono text-xs text-ink">
              .env.example
            </code>{' '}
            thành{' '}
            <code className="rounded border border-border bg-surface px-1 py-0.5 font-mono text-xs text-ink">
              .env.local
            </code>
            , điền{' '}
            <code className="font-mono text-xs text-ink">VITE_SUPABASE_URL</code> và{' '}
            <code className="font-mono text-xs text-ink">VITE_SUPABASE_ANON_KEY</code> rồi chạy lại{' '}
            <code className="font-mono text-xs text-ink">npm run dev</code>.
          </p>
        </div>
      </div>
    </BrutalCard>
  );
}
