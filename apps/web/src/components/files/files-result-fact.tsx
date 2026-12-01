import type { ReactNode } from 'react';

interface FilesResultFactProps {
  label: string
  children: ReactNode
}

export function FilesResultFact({ label, children }: FilesResultFactProps) {
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-4 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 wrap-anywhere text-foreground">{children}</dd>
    </div>
  );
}
