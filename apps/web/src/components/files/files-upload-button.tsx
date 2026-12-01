import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { useRef } from 'react';
import { useFilesUpload } from '@/hooks/use-files-upload';
import IconUpload from '~icons/lucide/upload';

export function FilesUploadButton() {
  const input = useRef<HTMLInputElement>(null);
  const { upload } = useFilesUpload();

  return (
    <>
      <input
        hidden
        multiple
        aria-label={m.files_upload()}
        ref={input}
        type="file"
        onChange={(event) => {
          upload([...event.target.files ?? []]);
          event.target.value = '';
        }}
      />
      <Button
        aria-label={m.files_upload()}
        size="sm"
        onClick={() => input.current?.click()}
      >
        <IconUpload />
        <span className="max-sm:hidden">{m.files_upload()}</span>
      </Button>
    </>
  );
}
