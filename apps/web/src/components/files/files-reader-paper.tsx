import { m } from '@repo/i18n/client';
import { cn } from '@repo/ui/cn';
import { filesMail } from '@/services/files/files.utils';
import { FilesMarks } from './files-marks';
import { FilesReaderSource } from './files-reader-source';
import type { FileDetail, FileHit, FilePassage } from '@repo/contracts/universal';

interface FilesReaderPaperProps {
  file: FileDetail
  hits: FileHit[]
  passages: FilePassage[]
  passageId: string | undefined
}

export function FilesReaderPaper({ file, hits, passages, passageId }: FilesReaderPaperProps) {
  const mail = file.kind === 'email' ? filesMail(passages) : null;
  const body = mail?.body ?? passages;
  const head = body === passages ? undefined : passages.at(0);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 rounded-xs bg-white p-10 text-base leading-relaxed text-zinc-800 border border-black/15 shadow-xs max-sm:p-5">
      {mail ? (
        <div className="flex flex-col gap-1 border-b border-zinc-200 pb-4" data-passage={head?.id}>
          {mail.subject ? <h2 className="text-xl font-semibold text-balance">{mail.subject}</h2> : null}
          {mail.from ? <p className="text-sm font-medium wrap-anywhere">{mail.from}</p> : null}
          {mail.to ? <p className="text-sm wrap-anywhere text-zinc-500">{m.files_mail_to({ to: mail.to })}</p> : null}
          {mail.date ? <p className="text-sm text-zinc-500">{mail.date}</p> : null}
          {mail.attachments ? <p className="text-sm wrap-anywhere text-zinc-500">{m.files_mail_attachments({ names: mail.attachments })}</p> : null}
        </div>
      ) : null}
      {body.map((passage, index) => (
        <div
          className={cn('-mx-3 flex flex-col items-start gap-2 rounded-md px-3 py-1', passage.id === passageId && 'bg-blue-50')}
          data-passage={passage.id}
          key={passage.id}
        >
          {passage.heading && !mail && passage.heading !== body[index - 1]?.heading ? <h3 className="text-lg font-semibold text-balance">{passage.heading}</h3> : null}
          <p className="max-w-full wrap-anywhere whitespace-pre-line">
            <FilesMarks
              hit={hits.find((hit) => hit.id === passage.id)}
              surface="paper"
              text={passage.text}
            />
          </p>
          {file.value_sources.filter((source) => source.passage_id === passage.id).map((source) => <FilesReaderSource key={source.id} source={source} />)}
        </div>
      ))}
    </div>
  );
}
