import { m } from '@repo/i18n/client';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyIcons, EmptyTitle } from '@repo/ui/empty';
import { useState } from 'react';
import { match, P } from 'ts-pattern';
import { DataModelProblem } from '@/components/data-model/data-model-problem';
import { useFilesLibrary } from '@/hooks/use-files-library';
import { useFilesSearch } from '@/hooks/use-files-search';
import { useFilesStored } from '@/hooks/use-files-stored';
import { FILES } from '@/services/files/files.constants';
import { filesGroups } from '@/services/files/files.utils';
import IconFiles from '~icons/lucide/files';
import { FilesCover } from './files-cover';
import { FilesHomeSkeleton } from './files-home-skeleton';
import { FilesHomeToolbar } from './files-home-toolbar';
import { FilesRecents } from './files-recents';
import { FilesSelectionBar } from './files-selection-bar';
import { FilesUploadButton } from './files-upload-button';
import type { FilesHomeStyle } from '@/types/files.types';
import type { FileGroup } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface FilesHomeProps {
  group: FileGroup
  isCovered: boolean
  children: ReactNode
}

export function FilesHome({ group, isCovered, children }: FilesHomeProps) {
  const library = useFilesLibrary({ isTrashed: false });
  const { search } = useFilesSearch();
  const { stored, save } = useFilesStored(FILES.coverKey);
  const [selected, setSelected] = useState<string[]>([]);
  const width = Math.min(FILES.coverMax, Math.max(FILES.coverMin, Number(stored) || FILES.coverDefault));
  const chosen = library.files.filter((file) => selected.includes(file.id));

  if (library.isComplete && chosen.length !== selected.length) {
    setSelected(chosen.map((file) => file.id));
  }

  const toggle = (fileId: string) => setSelected((current) => (current.includes(fileId) ? current.filter((id) => id !== fileId) : [...current, fileId]));

  const style: FilesHomeStyle = { '--files-cover': `${String(width)}px` };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" style={style}>
      <div
        className="flex min-h-0 flex-1 flex-col"
        inert={isCovered}
        role="presentation"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.defaultPrevented) {
            setSelected([]);
          }
        }}
      >
        <FilesHomeToolbar
          group={group}
          width={width}
          onSearch={search}
          onWidth={(next) => save(String(next))}
        />
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-28">
          {match(library)
            .with({ files: P.when((files) => files.length > 0) }, ({ files }) => (
              <>
                <FilesRecents />
                {filesGroups({ files, group }).map((section) => (
                  <section aria-label={section.label} key={section.key}>
                    <h2 className="sticky top-0 z-10 -mx-5 flex h-10 items-center gap-2 bg-background px-5 text-sm font-medium text-foreground">
                      {section.label}
                      <span className="font-normal text-muted-foreground tabular-nums">{section.files.length}</span>
                    </h2>
                    <div className="items-end gap-x-7 gap-y-6 pt-2 pb-6 max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-4 sm:flex sm:flex-wrap">
                      {section.files.map((file) => (
                        <FilesCover
                          file={file}
                          isSelected={selected.includes(file.id)}
                          isSelecting={chosen.length > 0}
                          key={file.id}
                          onSearch={search}
                          onToggle={toggle}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </>
            ))
            .with({ error: P.nonNullable }, ({ error, refetch }) => (
              <DataModelProblem
                error={error}
                failed={m.files_load_failed()}
                onRetry={() => void refetch()}
              />
            ))
            .with({ isComplete: true }, () => (
              <Empty className="h-full">
                <EmptyHeader>
                  <EmptyIcons><IconFiles /></EmptyIcons>
                  <EmptyTitle>{m.files_empty_title()}</EmptyTitle>
                  <EmptyDescription>{m.files_empty_description()}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent><FilesUploadButton /></EmptyContent>
              </Empty>
            ))
            .otherwise(() => <FilesHomeSkeleton />)}
        </div>
        {chosen.length > 0 ? <FilesSelectionBar files={chosen} onClear={() => setSelected([])} /> : null}
      </div>
      {children}
    </div>
  );
}
