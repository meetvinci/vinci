import { useFilesWidth } from '@/hooks/use-files-width';
import { filesSearchHits, filesSearchRows, filesSearchTiles } from '@/services/files-search/files-search.utils';
import { FilesResultTile } from './files-result-tile';
import type * as FilesTypes from '@/types/files.types';

interface FilesResultWallProps {
  results: FilesTypes.FilesResult[]
}

export function FilesResultWall({ results }: FilesResultWallProps) {
  const { ref, width } = useFilesWidth<HTMLDivElement>();
  const hits = filesSearchHits(results);
  const tiles = filesSearchTiles(hits);

  return (
    <div className="flex min-w-0 flex-col gap-7" ref={ref}>
      {filesSearchRows({ hits: tiles, width }).map((row) => (
        <div className="flex items-start gap-5" key={row[0].hit.id}>
          {row.map((tile) => {
            const shown = tiles.filter(({ file }) => file.id === tile.file.id);
            const rest = hits.filter(({ file, hit }) => file.id === tile.file.id && !shown.some((item) => item.hit === hit));
            const hidden = shown.at(-1)?.hit === tile.hit ? rest : [];

            return (
              <FilesResultTile
                hidden={hidden.map(({ hit }) => hit)}
                key={tile.hit.id}
                tile={tile}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
