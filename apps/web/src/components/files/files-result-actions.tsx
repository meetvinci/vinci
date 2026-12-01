import { useClipboardCopy } from '@repo/client/web';
import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { useRouter } from '@tanstack/react-router';
import { filesContentUrl } from '@/services/files/files.utils';
import IconCheck from '~icons/lucide/check';
import IconDownload from '~icons/lucide/download';
import IconLink from '~icons/lucide/link-2';
import type { FileHit, FileItem } from '@repo/contracts/universal';

interface FilesResultActionsProps {
  file: FileItem
  hit: FileHit
}

export function FilesResultActions({ file, hit }: FilesResultActionsProps) {
  const router = useRouter();
  const { copy, isCopied } = useClipboardCopy();

  return (
    <div className="mt-auto flex flex-wrap gap-1.5">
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
        onClick={() => {
          const { href } = router.buildLocation({
            to: '/library/$fileId',
            params: { fileId: file.id },
            search: { passage: hit.id },
          });

          void copy(new URL(href, location.origin).href);
        }}
      >
        {isCopied ? <IconCheck /> : <IconLink />}
        <span aria-live="polite">{isCopied ? m.files_copied() : m.files_copy_link()}</span>
      </Button>
    </div>
  );
}
