import { createFileRoute } from '@tanstack/react-router';
import { RoomsCall } from '@/components/rooms/rooms-call';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';
import { roomsDirectBot } from '@/services/rooms/rooms.client';

export const Route = createFileRoute('/_chat/rooms/direct/$handle/call')({
  loader: async ({ context, params }) => ({ bot: await roomsDirectBot(context.queryClient, params) }),
  component: DirectCallRoute,
});

function DirectCallRoute() {
  const { handle } = Route.useParams();
  const { navigate } = useDialogNavigation({ to: '/rooms/direct/$handle', params: { handle } });

  return <RoomsCall bot={Route.useLoaderData().bot} onClose={navigate} />;
}
