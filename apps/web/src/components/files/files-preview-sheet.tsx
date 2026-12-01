import { cn } from '@repo/ui/cn';
import { FILES } from '@/services/files/files.constants';
import { filesGrids } from '@/services/files/files.utils';
import { FilesCell } from './files-cell';
import { FilesPreviewFrame } from './files-preview-frame';
import type { FileHit, FilePassage } from '@repo/contracts/universal';

interface FilesPreviewSheetProps {
  hit: FileHit | undefined
  passages: FilePassage[]
}

export function FilesPreviewSheet({ hit, passages }: FilesPreviewSheetProps) {
  const grids = filesGrids(passages);
  const grid = grids.find((candidate) => candidate.sheet === (hit?.location.sheet ?? '')) ?? grids.at(0);
  const all = grid?.columns ?? [];
  const words = hit?.closeness === 'words' ? hit.ranges.map(([start, end]) => hit.text.slice(start, end)) : [];
  const cells = grid?.rows.find((row) => row.passage.id === hit?.id)?.cells;
  const last = Math.max(FILES.sheetColumns, 1 + all.findIndex((column) => words.some((word) => cells?.get(column)?.includes(word))));
  const columns = [...all.slice(0, 1), ...all.slice(last - FILES.sheetColumns + 1, last)];
  const rows = grid?.rows.slice(0, FILES.sheetRows) ?? [];
  const tracks = { gridTemplateColumns: `6cqw minmax(0,1.8fr) repeat(${String(Math.max(0, columns.length - 1))}, minmax(0,1fr))` };
  const line = 'grid shrink-0 border-b border-zinc-200';
  const cell = 'min-h-6 border-r border-zinc-200 px-1.5 py-1';
  const head = cn(cell, 'bg-zinc-100 text-center text-zinc-500');

  return (
    <FilesPreviewFrame className="flex flex-col bg-white text-xs text-zinc-800">
      <div className={line} style={tracks}>
        <span className={head} />
        {columns.map((column) => <span className={head} key={column}>{column}</span>)}
      </div>
      {rows.map((row, index) => {
        const isHit = hit !== undefined && row.passage.id === hit.id;

        return (
          <div
            className={cn(line, isHit && hit.closeness !== 'words' && 'bg-blue-100')}
            key={row.number}
            style={tracks}
          >
            <span className={head}>{row.number}</span>
            {columns.map((column) => {
              const value = row.cells.get(column) ?? '';

              return (
                <span className={cn(cell, isHit ? 'line-clamp-3' : 'truncate', index === 0 && 'font-semibold', /^[-€$£]?\d[\d.,\s]*[€%]?$/u.test(value) && 'text-right tabular-nums')} key={column}>
                  <FilesCell hit={isHit ? hit : undefined} value={value} />
                </span>
              );
            })}
          </div>
        );
      })}
      <div className="grid flex-1" style={tracks}>
        <span className={head} />
        {columns.map((column) => <span className={cell} key={column} />)}
      </div>
      {grid && grid.sheet !== '' ? <span className="absolute bottom-0 left-0 bg-zinc-100 px-2 py-1 font-medium">{grid.sheet}</span> : null}
    </FilesPreviewFrame>
  );
}
