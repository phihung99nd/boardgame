import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  Box,
  Check,
  Copy,
  Power,
  RotateCcw,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  formatConfigDisabledGamesSnippet,
  formatEnvDisabledGames,
} from '@/registry/game-config';
import {
  gameRegistry,
  type AdminGameEntry,
  type AdminGameRegistry,
} from '@/registry/game-registry';
import {
  BrutalBadge,
  BrutalButton,
  BrutalCard,
  BrutalInput,
  cn,
} from '@/shared/ui';
import { ThemeSwitcher } from '@/app/components/ThemeSwitcher';

type FilterTab = 'all' | 'enabled' | 'disabled';

export interface AdminPageProps {
  registry?: AdminGameRegistry;
}

function getSourceBadge(entry: AdminGameEntry): {
  label: string;
  tone: 'secondary' | 'warning' | 'neutral' | 'primary';
} | null {
  if (entry.hasLocalOverride) {
    return { label: 'Ghi đè local', tone: 'warning' };
  }
  if (entry.disableSource === 'env') {
    return { label: 'Từ ENV', tone: 'secondary' };
  }
  if (entry.disableSource === 'config') {
    return { label: 'Từ Config', tone: 'neutral' };
  }
  return null;
}

export function AdminPage({ registry = gameRegistry }: AdminPageProps) {
  const registryVersion = useSyncExternalStore(
    (onStoreChange) => registry.subscribe(onStoreChange),
    () => registry.getVersion(),
    () => 0
  );

  const [query, setQuery] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [copiedTarget, setCopiedTarget] = useState<'env' | 'config' | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const entries = useMemo(() => {
    void registryVersion;
    return registry.listAdminGameEntries();
  }, [registry, registryVersion]);

  const hasLocalOverride = useMemo(() => {
    void registryVersion;
    return registry.hasLocalOverride();
  }, [registry, registryVersion]);

  const disabledIds = useMemo(() => {
    void registryVersion;
    return registry.getDisabledGameIds();
  }, [registry, registryVersion]);

  const enabledCount = entries.filter((entry) => entry.enabled).length;
  const disabledCount = entries.length - enabledCount;

  const filteredEntries = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filterTab === 'enabled' && !entry.enabled) {
        return false;
      }
      if (filterTab === 'disabled' && entry.enabled) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      return (
        entry.manifest.name.toLowerCase().includes(normalizedQuery) ||
        entry.manifest.id.toLowerCase().includes(normalizedQuery) ||
        entry.manifest.shortDescription.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [entries, filterTab, query]);

  const envSnippet = formatEnvDisabledGames(disabledIds);
  const configSnippet = formatConfigDisabledGamesSnippet(disabledIds);

  async function handleCopy(target: 'env' | 'config', content: string) {
    try {
      await navigator.clipboard?.writeText(content);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
    setCopiedTarget(target);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopiedTarget(null);
      copyTimerRef.current = null;
    }, 2_000);
  }

  function handleEnableAll() {
    registry.setDisabledGameIds([]);
  }

  function handleDisableAll() {
    registry.setDisabledGameIds(entries.map((entry) => entry.manifest.id));
  }

  function handleResetOverrides() {
    registry.resetAdminOverrides();
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-bg text-ink">
      <header className="border-b-[3px] border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border-2 border-border bg-surface-alt px-3 py-2 text-xs sm:text-sm font-bold text-ink shadow-brutal-sm transition-transform duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
            <BrutalBadge tone="primary">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Quản trị</span>
            </BrutalBadge>
          </div>

          <ThemeSwitcher />
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <section className="flex flex-col gap-2">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-ink">
            Quản lý nạp Boardgame
          </h1>
          <p className="max-w-3xl text-sm sm:text-base text-ink-muted leading-relaxed">
            Bật hoặc tắt các tựa game được nạp vào ứng dụng mà không cần xóa thư mục trong{' '}
            <code className="font-mono text-xs sm:text-sm font-bold text-ink">
              src/games/
            </code>
            . Game đang tắt sẽ bị ẩn khỏi Trang chủ, Phòng chờ và không bao giờ tải mã nguồn khi vào phòng.
          </p>
          <BrutalCard variant="alt" elevation="sm" className="border-warning p-3.5">
            <p className="text-xs sm:text-sm font-semibold text-ink">
              <strong>Chỉ hoạt động ở local/dev:</strong> Khi build và deploy lên môi trường thật cho người chơi, nút <strong>Quản trị</strong>, đường dẫn <code className="font-mono text-xs font-bold">/admin</code> và ghi đè <code className="font-mono text-xs font-bold">localStorage</code> sẽ tự động bị ẩn và vô hiệu hóa hoàn toàn.
            </p>
          </BrutalCard>
        </section>

        <section
          aria-label="Thống kê nhanh"
          className="grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          <BrutalCard elevation="sm" className="p-4">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Tổng số trong source
            </span>
            <p className="mt-1 font-mono text-3xl font-bold text-ink">
              {entries.length}
            </p>
          </BrutalCard>

          <BrutalCard variant="alt" elevation="sm" className="p-4">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Đang bật (được nạp)
            </span>
            <p className="mt-1 font-mono text-3xl font-bold text-ink">
              {enabledCount}
            </p>
          </BrutalCard>

          <BrutalCard elevation="sm" className="p-4">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Đang tắt (đã ẩn)
            </span>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-3xl font-bold text-ink">
                {disabledCount}
              </p>
              <BrutalBadge tone={hasLocalOverride ? 'warning' : 'secondary'}>
                {hasLocalOverride ? 'Ghi đè trình duyệt' : 'Mặc định config/env'}
              </BrutalBadge>
            </div>
          </BrutalCard>
        </section>

        <BrutalCard elevation="md" className="p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="w-full lg:max-w-sm">
              <BrutalInput
                label="Tìm kiếm game"
                placeholder="Nhập tên hoặc ID game..."
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <BrutalButton
                variant="surface"
                size="sm"
                onClick={handleEnableAll}
                className="min-h-[44px]"
              >
                <Power className="h-4 w-4" aria-hidden="true" />
                <span>Bật tất cả</span>
              </BrutalButton>
              <BrutalButton
                variant="surface"
                size="sm"
                onClick={handleDisableAll}
                className="min-h-[44px]"
              >
                <Power className="h-4 w-4" aria-hidden="true" />
                <span>Tắt tất cả</span>
              </BrutalButton>
              <BrutalButton
                variant="secondary"
                size="sm"
                disabled={!hasLocalOverride}
                onClick={handleResetOverrides}
                className="min-h-[44px]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Khôi phục mặc định</span>
              </BrutalButton>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Lọc theo trạng thái nạp"
            className="flex flex-wrap items-center gap-2 border-t-2 border-border pt-3"
          >
            {(
              [
                { id: 'all', label: `Tất cả (${entries.length})` },
                { id: 'enabled', label: `Đang bật (${enabledCount})` },
                { id: 'disabled', label: `Đang tắt (${disabledCount})` },
              ] as const
            ).map((tab) => {
              const active = filterTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilterTab(tab.id)}
                  className={cn(
                    'min-h-[40px] rounded-md border-2 border-border px-3 py-1.5 text-xs sm:text-sm font-bold transition-transform duration-100 cursor-pointer',
                    active
                      ? 'bg-primary text-primary-ink shadow-brutal-sm'
                      : 'bg-surface-alt text-ink'
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </BrutalCard>

        <section aria-labelledby="admin-games-heading" className="flex flex-col gap-3">
          <h2
            id="admin-games-heading"
            className="font-display text-xl font-bold text-ink"
          >
            Danh sách module game ({filteredEntries.length})
          </h2>

          {filteredEntries.length === 0 ? (
            <BrutalCard variant="alt" elevation="sm" className="p-6 text-center">
              <Search className="mx-auto h-6 w-6 text-ink-muted" aria-hidden="true" />
              <p className="mt-2 text-sm font-bold text-ink">
                Không tìm thấy tựa game phù hợp.
              </p>
            </BrutalCard>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredEntries.map((entry) => {
                const { manifest } = entry;
                const sourceBadge = getSourceBadge(entry);

                return (
                  <BrutalCard
                    key={manifest.id}
                    elevation="md"
                    className={cn(
                      'p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
                      !entry.enabled && 'bg-surface-alt/80'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <BrutalBadge tone={entry.enabled ? 'success' : 'danger'}>
                          {entry.enabled ? 'Đang bật' : 'Đang tắt'}
                        </BrutalBadge>
                        {sourceBadge ? (
                          <BrutalBadge tone={sourceBadge.tone}>
                            {sourceBadge.label}
                          </BrutalBadge>
                        ) : null}
                        {manifest.renderMode === '3d' ? (
                          <BrutalBadge tone="accent">
                            <Box className="h-3 w-3" aria-hidden="true" />
                            <span>3D</span>
                          </BrutalBadge>
                        ) : null}
                        {manifest.supportsBots ? (
                          <BrutalBadge tone="secondary">
                            <Bot className="h-3 w-3" aria-hidden="true" />
                            <span>Bot AI</span>
                          </BrutalBadge>
                        ) : null}
                        {manifest.isInternalDemo ? (
                          <BrutalBadge tone="warning">Demo</BrutalBadge>
                        ) : null}
                      </div>

                      <div className="mt-2 flex flex-wrap items-baseline gap-2">
                        <h3 className="font-display text-lg font-bold text-ink">
                          {manifest.name}
                        </h3>
                        <code className="rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-xs font-bold text-ink-muted">
                          {manifest.id}
                        </code>
                      </div>

                      <p className="mt-1 text-sm text-ink-muted leading-relaxed">
                        {manifest.shortDescription}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-bold font-mono text-ink-muted">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          {manifest.minPlayers}–{manifest.maxPlayers} người
                        </span>
                        <span>~{manifest.estimatedMinutes} phút</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-3 border-t-2 border-border pt-3 sm:border-t-0 sm:pt-0">
                      <span className="text-xs font-bold uppercase tracking-wider text-ink-muted sm:hidden">
                        Trạng thái nạp
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={entry.enabled}
                        aria-label={`${entry.enabled ? 'Tắt' : 'Bật'} ${manifest.name}`}
                        onClick={() => registry.setGameEnabled(manifest.id, !entry.enabled)}
                        className={cn(
                          'inline-flex min-h-[44px] min-w-[132px] items-center justify-center gap-2 rounded-md border-2 border-border px-4 py-2 text-sm font-bold shadow-brutal-sm transition-transform duration-100 cursor-pointer',
                          'hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
                          entry.enabled
                            ? 'bg-success text-primary-ink'
                            : 'bg-surface text-ink'
                        )}
                      >
                        <Power className="h-4 w-4" aria-hidden="true" />
                        <span>{entry.enabled ? 'Đang bật' : 'Đã tắt'}</span>
                      </button>
                    </div>
                  </BrutalCard>
                );
              })}
            </div>
          )}
        </section>

        <BrutalCard elevation="lg" className="p-5 flex flex-col gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-ink">
              Xuất cấu hình deploy (áp dụng cho mọi người chơi)
            </h2>
            <p className="mt-1 text-sm text-ink-muted leading-relaxed">
              Thay đổi nút bật/tắt ở trên được lưu ngay vào <code className="font-mono text-xs font-bold text-ink">localStorage</code> trên trình duyệt này để kiểm thử tức thì. Để áp dụng cho toàn bộ người dùng khi deploy, hãy sao chép một trong hai đoạn cấu hình dưới đây:
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-2 rounded-md border-2 border-border bg-surface-alt p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-ink">
                  Biến môi trường (.env / Vercel)
                </span>
                <BrutalButton
                  variant="surface"
                  size="sm"
                  onClick={() => void handleCopy('env', envSnippet)}
                >
                  {copiedTarget === 'env' ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Đã sao chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sao chép</span>
                    </>
                  )}
                </BrutalButton>
              </div>
              <pre className="overflow-x-auto rounded border-2 border-border bg-bg p-3 font-mono text-xs text-ink">
                {envSnippet}
              </pre>
            </div>

            <div className="flex flex-col gap-2 rounded-md border-2 border-border bg-surface-alt p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-ink">
                  Mã nguồn (src/registry/game-config.ts)
                </span>
                <BrutalButton
                  variant="surface"
                  size="sm"
                  onClick={() => void handleCopy('config', configSnippet)}
                >
                  {copiedTarget === 'config' ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Đã sao chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sao chép</span>
                    </>
                  )}
                </BrutalButton>
              </div>
              <pre className="overflow-x-auto rounded border-2 border-border bg-bg p-3 font-mono text-xs text-ink">
                {configSnippet}
              </pre>
            </div>
          </div>
        </BrutalCard>
      </main>
    </div>
  );
}
