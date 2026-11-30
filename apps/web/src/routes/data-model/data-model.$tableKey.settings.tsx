import { createFileRoute } from '@tanstack/react-router';
import { DataModelTableSettings } from '@/components/data-model/data-model-table-settings';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/data-model/$tableKey/settings')({
  component: DataModelTableSettingsRoute,
});

function DataModelTableSettingsRoute() {
  const { tableKey } = Route.useParams();

  const { handleOpenChange } = useDialogNavigation({
    to: '/data-model/$tableKey',
    params: { tableKey },
    search: true,
  });

  return <DataModelTableSettings tableKey={tableKey} onOpenChange={handleOpenChange} />;
}
