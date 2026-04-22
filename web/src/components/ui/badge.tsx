import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// DESIGN-SYSTEM §3: Badge = rounded-full · 3 variants (accent / sage / 绯).
const badgeVariants = cva(
  'inline-flex items-center rounded-full border border-transparent px-2.5 py-0.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1',
  {
    variants: {
      variant: {
        default: 'bg-accent text-foreground',
        success:
          'bg-[color-mix(in_oklch,var(--color-success)_18%,var(--color-surface))] text-[color-mix(in_oklch,var(--color-success)_70%,var(--color-foreground))]',
        danger:
          'bg-[color-mix(in_oklch,var(--color-danger)_16%,var(--color-surface))] text-[color-mix(in_oklch,var(--color-danger)_70%,var(--color-foreground))]',
        outline: 'border-border text-foreground'
      }
    },
    defaultVariants: { variant: 'default' }
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
