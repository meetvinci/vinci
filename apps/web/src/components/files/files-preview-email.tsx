import { m } from '@repo/i18n/client';
import { FILES } from '@/services/files/files.constants';
import { filesMail } from '@/services/files/files.utils';
import { FilesMarks } from './files-marks';
import { FilesPreviewFrame } from './files-preview-frame';
import type { FileHit, FilePassage } from '@repo/contracts/universal';

interface FilesPreviewEmailProps {
  hit: FileHit | undefined
  passages: FilePassage[]
}

export function FilesPreviewEmail({ hit, passages }: FilesPreviewEmailProps) {
  const mail = filesMail(passages);
  const subject = mail.subject ?? hit?.heading;

  return (
    <FilesPreviewFrame className="flex flex-col gap-3 bg-white p-5 text-zinc-800">
      {subject ? <p className="line-clamp-2 shrink-0 text-base leading-tight font-semibold">{subject}</p> : null}
      {mail.from === null ? null : (
        <div className="flex shrink-0 items-center gap-2 border-b border-zinc-200 pb-3 text-xs text-zinc-500">
          <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-zinc-200 text-sm font-semibold text-zinc-600 uppercase">{mail.from.replace(/["<]/gu, '').slice(0, 1)}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-zinc-800">{mail.from}</span>
            {mail.to === null ? null : <span className="block truncate">{m.files_mail_to({ to: mail.to })}</span>}
          </span>
          {mail.date === null ? null : <span className="max-w-2/5 shrink-0 truncate">{mail.date}</span>}
        </div>
      )}
      {(hit ? [hit] : mail.body).map((passage) => (
        <p className="text-sm leading-relaxed whitespace-pre-line" key={passage.id}>
          <FilesMarks
            hit={hit}
            room={FILES.rooms.text}
            surface="paper"
            text={passage.text}
          />
        </p>
      ))}
    </FilesPreviewFrame>
  );
}
