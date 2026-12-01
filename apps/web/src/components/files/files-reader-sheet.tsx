import { m } from '@repo/i18n/client';
import { cn } from '@repo/ui/cn';
import { filesGrids } from '@/services/files/files.utils';
import { FilesCell } from './files-cell';
import { FilesReaderSource } from './files-reader-source';
import type { FileDetail, FileHit, FilePassage } from '@repo/contracts/universal';

interface FilesReaderSheetProps {
  file: FileDetail
  hits: FileHit[]
  passages: FilePassage[]
  passageId: string | undefined
}

export function FilesReaderSheet({ file, hits, passages, passageId }: FilesReaderSheetProps) {
  const cell = 'max-w-72 truncate border-r border-b border-zinc-200 px-2 py-1 text-left';
  const head = 'border-r border-b border-zinc-200 bg-zinc-100 px-2 py-1 text-center text-xs font-normal text-zinc-500';

  return (
    <div className="flex flex-col gap-6">
      {filesGrids(passages).map((grid) => (
        <section
          aria-label={grid.sheet || m.files_kind_sheet()}
          className="flex flex-col gap-2"
          key={grid.sheet}
        >
          {grid.sheet === '' ? null : <h2 className="text-sm font-medium text-foreground">{grid.sheet}</h2>}
          <div className="overflow-x-auto rounded-xs bg-white border border-black/15 shadow-xs">
            <table className="min-w-full border-separate border-spacing-0 text-sm text-zinc-800">
              <thead>
                <tr>
                  <th
                    aria-label={m.files_row()}
                    className={cn(head, 'sticky left-0')}
                    scope="col"
                  />
                  {grid.columns.map((column) => (
                    <th
                      className={head}
                      key={column}
                      scope="col"
                    >{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.rows.map((row, index) => {
                  const hit = hits.find((candidate) => candidate.id === row.passage.id);
                  const isFirst = grid.rows[index - 1]?.passage.id !== row.passage.id;
                  const sources = isFirst ? file.value_sources.filter((source) => source.passage_id === row.passage.id) : [];

                  return (
                    <tr
                      className={cn(row.passage.id === passageId && 'bg-blue-50', hit && hit.closeness !== 'words' && 'bg-blue-100')}
                      data-passage={isFirst ? row.passage.id : undefined}
                      key={row.number}
                    >
                      <th className={cn(head, 'sticky left-0 tabular-nums')} scope="row">{row.number}</th>
                      {grid.columns.map((column, position) => (
                        <td
                          className={cn(cell, index === 0 && 'font-semibold')}
                          key={column}
                          title={row.cells.get(column)}
                        >
                          <FilesCell hit={hit} value={row.cells.get(column) ?? ''} />
                          {position === 0 ? sources.map((source) => <FilesReaderSource key={source.id} source={source} />) : null}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
