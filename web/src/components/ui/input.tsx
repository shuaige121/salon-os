import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * shadcn Input · Claude override.
 * - rounded-sm (per DESIGN-SYSTEM.md §3)
 * - cinnamon focus ring via --ring
 */
const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-sm border border-input bg-surface-elev px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground shadow-xs transition-[box-shadow,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 file:mr-3 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export { Input };
