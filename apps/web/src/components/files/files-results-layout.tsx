import { fileLayout } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { Tabs, TabsList, TabsTrigger } from '@repo/ui/tabs';
import { match } from 'ts-pattern';
import IconWall from '~icons/lucide/layout-dashboard';
import IconList from '~icons/lucide/layout-list';
import type { FileLayout } from '@repo/contracts/universal';

interface FilesResultsLayoutProps {
  layout: FileLayout
  onLayout: (layout: FileLayout) => void
}

export function FilesResultsLayout({ layout, onLayout }: FilesResultsLayoutProps) {
  return (
    <Tabs
      aria-label={m.files_layout()}
      value={layout}
      onValueChange={(value) => onLayout(fileLayout.parse(value))}
    >
      <TabsList>
        {fileLayout.options.map((option) => {
          const { label, icon } = match(option)
            .with('list', () => ({ label: m.files_layout_list(), icon: <IconList aria-hidden="true" /> }))
            .with('wall', () => ({ label: m.files_layout_wall(), icon: <IconWall aria-hidden="true" /> }))
            .exhaustive();

          return (
            <TabsTrigger
              key={option}
              title={m.files_layout_key({ layout: label })}
              value={option}
            >
              {icon}
              {label}
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}
