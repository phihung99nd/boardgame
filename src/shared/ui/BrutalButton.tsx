import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';

const brutalButtonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 font-sans font-bold tracking-tight',
    'select-none cursor-pointer transition-transform duration-100',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-accent focus-visible:ring-offset-bg',
    'enabled:hover:-translate-x-0.5 enabled:hover:-translate-y-0.5',
    'enabled:active:translate-x-[3px] enabled:active:translate-y-[3px] enabled:active:shadow-none',
    'disabled:opacity-55 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-x-0 disabled:translate-y-0',
  ].join(' '),
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-ink border-2 border-border shadow-brutal',
        secondary: 'bg-secondary text-secondary-ink border-2 border-border shadow-brutal',
        accent: 'bg-accent text-accent-ink border-2 border-border shadow-brutal',
        surface: 'bg-surface text-ink border-2 border-border shadow-brutal',
        danger: 'bg-danger text-danger-ink border-2 border-border shadow-brutal',
        ghost:
          'bg-transparent text-ink border-2 border-transparent shadow-none enabled:hover:border-border enabled:hover:bg-surface-alt',
      },
      size: {
        sm: 'min-h-[36px] px-3 py-1.5 text-xs rounded-md',
        md: 'min-h-[44px] px-4 py-2 text-sm rounded-md',
        lg: 'min-h-[48px] px-6 py-3 text-base rounded-lg border-[3px]',
        icon: 'min-h-[44px] min-w-[44px] p-2 text-sm rounded-md',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface BrutalButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof brutalButtonVariants> {}

export const BrutalButton = forwardRef<HTMLButtonElement, BrutalButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(brutalButtonVariants({ variant, size }), className)}
        {...props}
      />
    );
  }
);

BrutalButton.displayName = 'BrutalButton';
