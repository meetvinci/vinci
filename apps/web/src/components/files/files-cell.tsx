import { filesSearchName } from '@/services/files-search/files-search.utils';
import { FILES } from '@/services/files/files.constants';
import { FilesMarks } from './files-marks';
import type { FileHit } from '@repo/contracts/universal';

interface FilesCellProps {
  hit: FileHit | undefined
  value: string
}

export function FilesCell({ hit, value }: FilesCellProps) {
  const words = hit?.closeness === 'words' ? hit.ranges.map(([start, end]) => hit.text.slice(start, end)) : [];
  const ranges = words.flatMap((word) => filesSearchName({ name: value, query: `"${word}"` }));

  return (
    <FilesMarks
      hit={ranges.length > 0 ? { closeness: 'words', ranges } : undefined}
      room={FILES.rooms.cell}
      surface="paper"
      text={value}
    />
  );
}
