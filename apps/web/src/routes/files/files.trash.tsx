import { m } from '@repo/i18n/client';
import { createFileRoute, Outlet } from '@tanstack/react-router';
import { FilesTrash } from '@/components/files/files-trash';
import { seoHead } from '@/services/seo/seo.utils';

export const Route = createFileRoute('/_chat/library/trash')({
  head: () => seoHead({ title: m.files_trash() }),
  loader: () => ({ breadcrumb: m.files_trash() }),
  component: FilesTrashRoute,
});

function FilesTrashRoute() {
  return (
    <>
      <FilesTrash />
      <Outlet />
    </>
  );
}
