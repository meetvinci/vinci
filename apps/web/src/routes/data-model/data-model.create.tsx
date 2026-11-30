import { createFileRoute } from '@tanstack/react-router';
import { DataModelTableCreate } from '@/components/data-model/data-model-table-create';

export const Route = createFileRoute('/_chat/data-model/create')({
  component: DataModelCreateRoute,
});

function DataModelCreateRoute() {
  const navigate = Route.useNavigate();

  return <DataModelTableCreate onCreated={(tableKey) => void navigate({ to: '/data-model/$tableKey', params: { tableKey } })} />;
}
