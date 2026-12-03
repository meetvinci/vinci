import { useClipboardCopy } from '@repo/client/web';
import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Link } from '@tanstack/react-router';
import { useFilesEdit } from '@/hooks/use-files-edit';
import { filesContentUrl, filesDay, filesFacts, filesSourceName } from '@/services/files/files.utils';
import IconBot from '~icons/lucide/bot';
import IconCheck from '~icons/lucide/check';
import IconDownload from '~icons/lucide/download';
import IconLink from '~icons/lucide/link-2';
import IconPlus from '~icons/lucide/plus';
import IconTrash from '~icons/lucide/trash-2';
import IconUser from '~icons/lucide/user';
import { FilesDetailsSection } from './files-details-section';
import { FilesIcon } from './files-icon';
import { FilesStatus } from './files-status';
import { FilesTag } from './files-tag';
import { FilesTagPicker } from './files-tag-picker';
import type { FileDetail } from '@repo/contracts/universal';

interface FilesDetailsProps {
  file: FileDetail
  onTrash: () => void
  onSearch: (query: string) => void
}

export function FilesDetails({ file, onTrash, onSearch }: FilesDetailsProps) {
  const { tag } = useFilesEdit();
  const { copy, isCopied } = useClipboardCopy();

  return (
    <div className="flex flex-col gap-5 text-sm text-foreground">
      <div className="flex flex-wrap gap-1.5">
        <Button
          render={(
            <a
              aria-label={m.files_download()}
              download={file.name}
              href={filesContentUrl({ fileId: file.id, isInline: false })}
            />
          )}
          size="xs"
          variant="outline"
        >
          <IconDownload />
          {m.files_download()}
        </Button>
        <Button
          size="xs"
          variant="outline"
          onClick={() => void copy(location.href)}
        >
          {isCopied ? <IconCheck /> : <IconLink />}
          <span aria-live="polite">{isCopied ? m.files_copied() : m.files_copy_link()}</span>
        </Button>
        <Button
          size="xs"
          variant="outline"
          onClick={onTrash}
        >
          <IconTrash />
          {m.files_trash_move()}
        </Button>
      </div>
      <FilesDetailsSection title={m.files_tags()}>
        <div className="flex flex-wrap items-center gap-1">
          {file.tags.map((item) => (
            <FilesTag
              key={item}
              tag={item}
              onRemove={() => tag({
                fileIds: [file.id],
                add: [],
                remove: [item],
              })}
              onSearch={onSearch}
            />
          ))}
          <FilesTagPicker files={[file]} variant="quiet">
            <IconPlus />
            {m.files_tag()}
          </FilesTagPicker>
        </div>
      </FilesDetailsSection>
      <FilesDetailsSection title={m.files_added_by()}>
        <span className="flex min-w-0 items-center gap-2">
          {file.source ? <IconBot aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" /> : <IconUser aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />}
          <span className="min-w-0 truncate" title={filesSourceName(file)}>{filesSourceName(file)}</span>
          <span className="shrink-0 text-muted-foreground">{filesDay(file.created_at)}</span>
        </span>
      </FilesDetailsSection>
      {file.similar.length > 0 ? (
        <FilesDetailsSection title={m.files_similar()}>
          <ul className="flex flex-col">
            {file.similar.map((similar) => (
              <li key={similar.id}>
                <Link
                  className="-mx-2 flex items-center gap-2 rounded-md px-2 py-1 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                  params={{ fileId: similar.id }}
                  search={({ group }) => ({ group })}
                  to="/library/$fileId"
                >
                  <FilesIcon kind={similar.kind} />
                  <span className="truncate">{similar.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </FilesDetailsSection>
      ) : null}
      <FilesDetailsSection title={m.files_about()}>
        <span className="text-muted-foreground">{filesFacts(file)}</span>
        <FilesStatus file={file} variant="block" />
      </FilesDetailsSection>
    </div>
  );
}
