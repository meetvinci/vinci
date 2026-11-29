import { chatQueries } from '@repo/client/react';
import { LayoutNotFound } from '@repo/ui/layout/layout-error';
import { createFileRoute, Outlet, useMatch } from '@tanstack/react-router';
import { RoomsPage } from '@/components/rooms/rooms-page';
import { roomsDirectBot } from '@/services/rooms/rooms.client';
import { RPC_CONTEXT } from '@/services/rpc/rpc.constants';
import { seoHead } from '@/services/seo/seo.utils';

export const Route = createFileRoute('/_chat/rooms/direct/$handle')({
  loader: async ({ context, params }) => {
    const bot = await roomsDirectBot(context.queryClient, params);
    await context.queryClient.ensureQueryData(chatQueries.initialView(RPC_CONTEXT, { botId: bot.id }));

    return { botId: bot.id, title: bot.name };
  },
  head: ({ loaderData }) => seoHead({ title: loaderData?.title }),
  component: DirectRoomRoute,
  notFoundComponent: LayoutNotFound,
});

function DirectRoomRoute() {
  const { botId } = Route.useLoaderData();
  const pair = useMatch({ from: '/_chat/rooms/direct/$handle/with/$peer/$conversationId/$deliveryId', shouldThrow: false });
  const activity = useMatch({ from: '/_chat/rooms/direct/$handle/activity', shouldThrow: false });

  return (
    <>
      {pair || activity ? null : <RoomsPage botId={botId} />}
      <Outlet />
    </>
  );
}
