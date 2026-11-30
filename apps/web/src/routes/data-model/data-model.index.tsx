import { createFileRoute } from '@tanstack/react-router';
import { DataModelHome } from '@/components/data-model/data-model-home';

export const Route = createFileRoute('/_chat/data-model/')({
  component: DataModelHome,
});
