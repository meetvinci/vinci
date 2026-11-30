import { Link } from '@tanstack/react-router';
import type * as FilesTypes from '@/types/files.types';
import type { ComponentProps } from 'react';

interface FilesResultLinkProps extends FilesTypes.FilesResultStep, Pick<ComponentProps<'a'>, 'aria-label' | 'children' | 'className' | 'style'> {
  isTile?: boolean
}

export function FilesResultLink({ fileId, passageId, isTile = false, ...props }: FilesResultLinkProps) {
  return (
    <Link
      data-tile={isTile ? '' : undefined}
      from="/library/search"
      params={{ fileId }}
      search={(previous) => ({ ...previous, passage: passageId })}
      to="/library/search/$fileId"
      {...props}
    />
  );
}
