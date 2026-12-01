import { m } from '@repo/i18n/client';
import { useEffect, useRef } from 'react';
import { filesSearchSeek } from '@/services/files-search/files-search.utils';
import { filesCaptions, filesContentUrl, filesHasPages, filesPageUrl } from '@/services/files/files.utils';
import { FilesPreviewAudio } from './files-preview-audio';
import { FilesReaderPassage } from './files-reader-passage';
import type { FileDetail, FileHit, FilePassage } from '@repo/contracts/universal';

interface FilesReaderMediaProps {
  file: FileDetail
  hits: FileHit[]
  passages: FilePassage[]
  passageId: string | undefined
  onPassage: (passageId: string) => void
}

export function FilesReaderMedia({ file, hits, passages, passageId, onPassage }: FilesReaderMediaProps) {
  const player = useRef<HTMLMediaElement>(null);
  const passage = passages.find((item) => item.id === passageId) ?? passages.at(0);
  const source = filesContentUrl({ fileId: file.id, isInline: true });

  const start = passageId === undefined ? undefined : passage?.location.time_start_ms;

  useEffect(() => filesSearchSeek({ player: player.current, start }), [passageId, start]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      {file.kind === 'video' ? (
        <video
          controls
          playsInline
          aria-label={file.name}
          className="aspect-video w-full rounded-xs bg-black"
          poster={filesHasPages(file) ? filesPageUrl({ fileId: file.id, page: 1 }) : undefined}
          preload="metadata"
          ref={(node) => {
            player.current = node;
          }}
          src={source}
          onLoadedMetadata={(event) => filesSearchSeek({ player: event.currentTarget, start })}
        >
          <track
            kind="captions"
            label={m.files_transcript()}
            src={filesCaptions(passages)}
          />
        </video>
      ) : (
        <>
          <div className="aspect-video w-full overflow-hidden rounded-xs">
            <FilesPreviewAudio
              file={file}
              hit={hits.find((hit) => hit.id === passage?.id)}
              passage={passage}
              passages={passages}
            />
          </div>
          <audio
            controls
            aria-label={file.name}
            className="w-full"
            preload="metadata"
            ref={(node) => {
              player.current = node;
            }}
            src={source}
            onLoadedMetadata={(event) => filesSearchSeek({ player: event.currentTarget, start })}
          >
            <track
              kind="captions"
              label={m.files_transcript()}
              src={filesCaptions(passages)}
            />
          </audio>
        </>
      )}
      {passages.length > 0 ? (
        <section aria-label={m.files_transcript()} className="flex flex-col gap-1">
          {passages.map((item) => (
            <FilesReaderPassage
              file={file}
              hits={hits}
              item={item}
              key={item.id}
              passageId={passageId}
              onPassage={() => {
                filesSearchSeek({ player: player.current, start: item.location.time_start_ms });
                onPassage(item.id);
              }}
            />
          ))}
        </section>
      ) : null}
    </div>
  );
}
