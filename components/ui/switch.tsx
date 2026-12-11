'use client';

import { Switch as SwitchPrimitive } from '@base-ui/react/switch';

import { cn } from '@/lib/utils';

function Switch({
  className,
  size = 'default',
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: 'sm' | 'default';
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        'peer group/switch relative inline-flex h-6 w-11 shrink-0 items-center rounded-[var(--tool-radius)] border border-[var(--tool-field-line,var(--tool-line))] p-[3px] transition-colors outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring data-checked:border-[var(--tool-accent-line)] data-checked:bg-[var(--tool-accent)] data-unchecked:bg-secondary data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-4 rounded-[calc(var(--tool-radius)*0.6)] bg-[var(--tool-muted)] transition-transform data-checked:translate-x-5 data-checked:bg-[var(--tool-accent-fg)] data-unchecked:translate-x-0 motion-reduce:transition-none"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
