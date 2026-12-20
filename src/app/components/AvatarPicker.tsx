import { Check } from 'lucide-react';
import { AVATARS } from '@/core';
import { cn } from '@/shared/ui';

export interface AvatarPickerProps {
  value: string;
  onChange: (avatarId: string) => void;
  disabled?: boolean;
}

export function AvatarPicker({ value, onChange, disabled = false }: AvatarPickerProps) {
  const selectedAvatar =
    AVATARS.find((avatar) => avatar.id === value) ?? AVATARS[0];

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-sans font-bold uppercase tracking-wider text-ink">
          Chọn Avatar
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-border bg-surface-alt px-2.5 py-0.5 text-xs font-bold text-ink">
          <span aria-hidden="true">{selectedAvatar.emoji}</span>
          <span>{selectedAvatar.label}</span>
        </span>
      </div>

      <div
        role="group"
        aria-label="Danh sách avatar"
        className="grid grid-cols-4 gap-2 sm:grid-cols-8"
      >
        {AVATARS.map((avatar) => {
          const isSelected = avatar.id === value;
          return (
            <button
              key={avatar.id}
              type="button"
              disabled={disabled}
              aria-label={avatar.label}
              aria-pressed={isSelected}
              title={avatar.label}
              onClick={() => onChange(avatar.id)}
              className={cn(
                'relative flex min-h-[48px] min-w-[44px] items-center justify-center rounded-lg border-2 border-border p-1.5 transition-transform duration-100 cursor-pointer',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-accent focus-visible:ring-offset-bg',
                'disabled:opacity-55 disabled:cursor-not-allowed',
                isSelected
                  ? 'bg-primary shadow-brutal -translate-x-0.5 -translate-y-0.5 ring-2 ring-accent ring-offset-1 ring-offset-bg'
                  : 'bg-surface shadow-brutal-sm hover:-translate-x-0.5 hover:-translate-y-0.5'
              )}
            >
              <span
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full border-2 border-border text-lg leading-none',
                  avatar.bgClass
                )}
                aria-hidden="true"
              >
                {avatar.emoji}
              </span>
              {isSelected ? (
                <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-border bg-success text-primary-ink">
                  <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
