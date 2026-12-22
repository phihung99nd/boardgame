import { useEffect, useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from './utils';
import { BrutalButton } from './BrutalButton';

export interface BrutalModalProps {
  open: boolean;
  onClose?: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  closeOnBackdrop?: boolean;
  className?: string;
}

export function BrutalModal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  closeOnBackdrop = true,
  className,
}: BrutalModalProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open || !onClose) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-shadow/55"
      onClick={(event) => {
        if (closeOnBackdrop && onClose && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          'w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg border-[3px] border-border bg-surface text-ink p-5 sm:p-6 shadow-brutal-lg',
          className
        )}
      >
        {(title || onClose) ? (
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              {title ? (
                <h2
                  id={titleId}
                  className="font-display text-xl font-bold tracking-tight text-ink"
                >
                  {title}
                </h2>
              ) : null}
              {description ? (
                <p id={descriptionId} className="mt-1 text-sm text-ink-muted">
                  {description}
                </p>
              ) : null}
            </div>
            {onClose ? (
              <BrutalButton
                variant="surface"
                size="icon"
                aria-label="Đóng hộp thoại"
                onClick={onClose}
                className="shrink-0 shadow-brutal-sm"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </BrutalButton>
            ) : null}
          </div>
        ) : null}

        <div>{children}</div>

        {footer ? (
          <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t-2 border-border pt-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
