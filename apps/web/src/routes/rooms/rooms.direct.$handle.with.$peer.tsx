import { chatPairSearch } from '@repo/contracts/universal';
import { createFileRoute } from '@tanstack/react-router';
import { RoomsPair } from '@/components/rooms/rooms-pair';
import { roomsDirectBot } from '@/services/rooms/rooms.client';

export const Route = createFileRoute('/_chat/rooms/direct/$handle/with/$peer/$conversationId/$deliveryId')({
  validateSearch: chatPairSearch,
  loader: async ({ context, params }) => {
    const [chat, other] = await Promise.all([
      roomsDirectBot(context.queryClient, params),
      roomsDirectBot(context.queryClient, { handle: params.peer }),
    ]);

    return { chat, other, conversationId: Number(params.conversationId), deliveryId: Number(params.deliveryId) };
  },
  component: DirectPairRoute,
});

function DirectPairRoute() {
  const { chat, other, conversationId, deliveryId } = Route.useLoaderData();
  const { isReceived } = Route.useSearch();
  const [sender, peer] = isReceived ? [other, chat] : [chat, other];

  return (
    <RoomsPair
      chat={chat}
      conversationId={conversationId}
      deliveryId={deliveryId}
      key={`${peer.id}-${conversationId}-${deliveryId}`}
      peer={peer}
      sender={sender}
    />
  );
}
