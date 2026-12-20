import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { cn } from './utils';

export interface BrutalInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  containerClassName?: string;
}

export const BrutalInput = forwardRef<HTMLInputElement, BrutalInputProps>(
  (
    { className, containerClassName, label, error, hint, id, ...props },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;

    return (
      <div className={cn('w-full', containerClassName)}>
        {label ? (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-xs font-sans font-bold uppercase tracking-wider text-ink"
          >
            {label}
          </label>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          className={cn(
            'w-full min-h-[44px] rounded-md border-2 bg-surface px-3 py-2 text-sm sm:text-base font-sans text-ink placeholder:text-ink-muted shadow-brutal-sm transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-accent focus-visible:ring-offset-bg',
            'disabled:opacity-55 disabled:cursor-not-allowed',
            error ? 'border-danger' : 'border-border',
            className
          )}
          {...props}
        />
        {error ? (
          <p role="alert" className="mt-1.5 text-xs font-semibold text-danger">
            {error}
          </p>
        ) : hint ? (
          <p className="mt-1.5 text-xs text-ink-muted">{hint}</p>
        ) : null}
      </div>
    );
  }
);

BrutalInput.displayName = 'BrutalInput';
