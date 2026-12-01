import { FilesIcon } from './files-icon';
import { FilesPreviewFrame } from './files-preview-frame';
import type { FileItem } from '@repo/contracts/universal';

interface FilesPreviewBlankProps {
  file: FileItem
}

export function FilesPreviewBlank({ file }: FilesPreviewBlankProps) {
  const extension = /\.(?<extension>[a-z0-9]{1,5})$/iu.exec(file.name)?.groups?.extension;

  return (
    <FilesPreviewFrame className="flex flex-col items-center justify-center gap-4 bg-muted">
      <FilesIcon className="size-14" kind={file.kind} />
      {extension ? <span className="text-xl font-medium text-muted-foreground uppercase">{extension}</span> : null}
    </FilesPreviewFrame>
  );
}
