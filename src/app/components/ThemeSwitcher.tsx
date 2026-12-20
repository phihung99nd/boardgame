import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Palette } from 'lucide-react';
import { THEMES, getThemeById } from '@/core';
import { BrutalButton, cn } from '@/shared/ui';
import { useAppStore } from '@/app/store/useAppStore';

export interface ThemeSwitcherProps {
  className?: string;
}

export function ThemeSwitcher({ className }: ThemeSwitcherProps) {
  const themeId = useAppStore((state) => state.themeId);
  const setThemeId = useAppStore((state) => state.setThemeId);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentTheme = getThemeById(themeId);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn('relative inline-block', className)}>
      <BrutalButton
        variant="surface"
        size="sm"
        aria-label={`Đổi giao diện: ${currentTheme.name}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="min-h-[44px] gap-2 px-3 shadow-brutal-sm"
      >
        <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="flex items-center gap-1" aria-hidden="true">
          <span
            className="h-3 w-3 rounded-full border border-border"
            style={{ backgroundColor: currentTheme.primary }}
          />
          <span
            className="h-3 w-3 rounded-full border border-border"
            style={{ backgroundColor: currentTheme.secondary }}
          />
          <span
            className="h-3 w-3 rounded-full border border-border"
            style={{ backgroundColor: currentTheme.accent }}
          />
        </span>
        <span className="hidden sm:inline text-xs font-bold">
          {currentTheme.name}
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 transition-transform duration-150',
            open && 'rotate-180'
          )}
          aria-hidden="true"
        />
      </BrutalButton>

      {open ? (
        <div
          role="listbox"
          aria-label="Chọn chủ đề màu sắc"
          className="absolute right-0 z-50 mt-2 w-64 rounded-lg border-[3px] border-border bg-surface p-2 text-ink shadow-brutal-lg"
        >
          <p className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-ink-muted">
            Chủ đề giao diện
          </p>
          <div className="mt-1 flex flex-col gap-1.5">
            {THEMES.map((theme) => {
              const isSelected = theme.id === themeId;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    setThemeId(theme.id);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full min-h-[44px] items-center justify-between gap-2 rounded-md border-2 px-2.5 py-2 text-left text-sm font-semibold transition-transform duration-100 cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1',
                    isSelected
                      ? 'border-border bg-primary text-primary-ink shadow-brutal-sm'
                      : 'border-transparent bg-surface-alt/60 text-ink hover:border-border hover:-translate-x-0.5 hover:-translate-y-0.5'
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="flex items-center -space-x-1" aria-hidden="true">
                      <span
                        className="h-4 w-4 rounded-full border-2 border-border"
                        style={{ backgroundColor: theme.bg }}
                      />
                      <span
                        className="h-4 w-4 rounded-full border-2 border-border"
                        style={{ backgroundColor: theme.primary }}
                      />
                      <span
                        className="h-4 w-4 rounded-full border-2 border-border"
                        style={{ backgroundColor: theme.accent }}
                      />
                    </span>
                    <span>{theme.name}</span>
                  </span>
                  {isSelected ? (
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
