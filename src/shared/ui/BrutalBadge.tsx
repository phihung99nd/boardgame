import { forwardRef, type HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';

const brutalBadgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border-2 border-border px-2.5 py-0.5 text-xs font-sans font-bold uppercase tracking-wider shadow-brutal-sm whitespace-nowrap',
  {
    variants: {
      tone: {
        primary: 'bg-primary text-primary-ink',
        secondary: 'bg-secondary text-secondary-ink',
        accent: 'bg-accent text-accent-ink',
        success: 'bg-success text-primary-ink',
        warning: 'bg-warning text-primary-ink',
        danger: 'bg-danger text-danger-ink',
        neutral: 'bg-surface-alt text-ink',
      },
    },
    defaultVariants: {
      tone: 'neutral',
    },
  }
);

export interface BrutalBadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof brutalBadgeVariants> {}

export const BrutalBadge = forwardRef<HTMLSpanElement, BrutalBadgeProps>(
  ({ className, tone, ...props }, ref) => {
    return (
      <span
        ref={ref}
        className={cn(brutalBadgeVariants({ tone }), className)}
        {...props}
      />
    );
  }
);

BrutalBadge.displayName = 'BrutalBadge';
