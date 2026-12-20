import { forwardRef, type HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';

const brutalCardVariants = cva('border-border', {
  variants: {
    variant: {
      surface: 'bg-surface text-ink',
      alt: 'bg-surface-alt text-ink',
      primary: 'bg-primary text-primary-ink',
    },
    elevation: {
      sm: 'border-2 rounded-md shadow-brutal-sm',
      md: 'border-2 rounded-lg shadow-brutal',
      lg: 'border-[3px] rounded-lg shadow-brutal-lg',
    },
  },
  defaultVariants: {
    variant: 'surface',
    elevation: 'md',
  },
});

export interface BrutalCardProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof brutalCardVariants> {}

export const BrutalCard = forwardRef<HTMLDivElement, BrutalCardProps>(
  ({ className, variant, elevation, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(brutalCardVariants({ variant, elevation }), className)}
        {...props}
      />
    );
  }
);

BrutalCard.displayName = 'BrutalCard';
