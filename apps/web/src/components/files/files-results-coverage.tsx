import { m } from '@repo/i18n/client';
import { Link } from '@tanstack/react-router';
import { match } from 'ts-pattern';
import type * as FilesTypes from '@/types/files.types';
import type { FileCoverage, FileSearchResult } from '@repo/contracts/universal';

interface FilesResultsCoverageProps {
  results: FilesTypes.FilesResult[]
  coverage: FileSearchResult | undefined
}

export function FilesResultsCoverage({ results, coverage }: FilesResultsCoverageProps) {
  const passages = results.reduce((sum, { hits }) => sum + hits.length, 0);
  const files = m.files_found_files({ count: results.length });

  const line = match({ passages, files: results.length })
    .with({ files: 0 }, () => null)
    .with({ passages: 0 }, () => files)
    .otherwise(() => m.files_found_in({ passages: m.files_found_passages({ count: passages }), files }));

  return (
    <p aria-live="polite" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
      {line === null ? null : <span>{line}</span>}
      {coverage ? (
        <>
          {line === null ? null : <span aria-hidden="true">·</span>}
          <span>{m.files_coverage({ searched: coverage.searched, total: coverage.total })}</span>
          {coverage.reading > 0 ? <FilesResultsCoverageLink label={m.files_coverage_reading({ count: coverage.reading })} status="reading" /> : null}
          {coverage.unreadable > 0 ? <FilesResultsCoverageLink label={m.files_coverage_unreadable({ count: coverage.unreadable })} status="unreadable" /> : null}
        </>
      ) : null}
    </p>
  );
}

interface FilesResultsCoverageLinkProps {
  label: string
  status: FileCoverage
}

function FilesResultsCoverageLink({ label, status }: FilesResultsCoverageLinkProps) {
  return (
    <>
      <span aria-hidden="true">·</span>
      <Link
        className="rounded-xs underline decoration-muted-foreground/40 underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        from="/library/search"
        search={(previous) => ({ ...previous, q: undefined, status })}
        to="/library/search"
      >{label}</Link>
    </>
  );
}
