import type { ReactNode } from 'react';

interface FilesDetailsSectionProps {
  title: string
  action?: ReactNode
  children: ReactNode
}

export function FilesDetailsSection({ title, action, children }: FilesDetailsSectionProps) {
  return (
    <section className="flex min-w-0 flex-col gap-1.5">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
