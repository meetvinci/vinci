import { chatActivityMessage, chatActivityStartedAt } from '@repo/client/client';
import { chatQueries, useChatExchange, useChatRoom } from '@repo/client/react';
import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { MessageScrollerProvider } from '@repo/ui/message-scroller';
import { PaneFooter, PaneHeader } from '@repo/ui/pane';
import { RoomsChatRuns } from '@repo/ui/rooms/rooms-chat-runs';
import { RoomsPairPill } from '@repo/ui/rooms/rooms-pair-pill';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { RoomsChatTranscript } from '@/components/rooms/rooms-chat-transcript';
import { roomsLink } from '@/services/rooms/rooms.client';
import { rpc } from '@/services/rpc/rpc.client';
import { RPC_CONTEXT } from '@/services/rpc/rpc.constants';
import type { Bot, ConversationView } from '@repo/contracts/universal';

const ROOMS_PAIR_OLDER = { isEnabled: false, isLoading: false, onLoad: () => undefined };

interface RoomsPairViewProps {
  chat: Bot
  sender: Bot
  peer: Bot
  bots: Bot[]
  view: ConversationView
  deliveryId: number
}

function RoomsPairView({ chat, sender, peer, bots, view, deliveryId }: RoomsPairViewProps) {
  const room = useChatRoom({
    bot: peer,
    bots,
    view,
    outgoing: [],
  });

  const exchange = useChatExchange({
    messages: room.messages,
    older: room.older,
    askerId: sender.id,
    deliveryId,
  });

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <PaneHeader>
        <RoomsPairPill peer={peer} sender={sender} />
      </PaneHeader>
      <RoomsChatTranscript
        isReadOnly
        bot={peer}
        bots={bots}
        focusedEntryId={undefined}
        footer={exchange.isLatest ? (
          <RoomsChatRuns
            activity={room.activity}
            approvals={room.approvals}
            bot={peer}
            draft={chatActivityMessage(room.messages)}
            failure={room.failure}
            questions={room.questions}
            startedAt={chatActivityStartedAt(room.messages)}
          />
        ) : null}
        messages={exchange.messages}
        older={ROOMS_PAIR_OLDER}
        reactions={room.reactions}
        onReply={() => undefined}
      />
      {exchange.messages.length === 0 && !exchange.isLoading ? <p className="py-6 text-center text-xs text-muted-foreground">{m.rooms_exchange_missing()}</p> : null}
      <PaneFooter>
        <Button asChild variant="outline">
          <Link {...roomsLink(chat)}>{m.rooms_pair_close()}</Link>
        </Button>
      </PaneFooter>
    </div>
  );
}

interface RoomsPairProps {
  chat: Bot
  sender: Bot
  peer: Bot
  conversationId: number
  deliveryId: number
}

export function RoomsPair({ chat, sender, peer, conversationId, deliveryId }: RoomsPairProps) {
  const { data: bots } = useSuspenseQuery(rpc.bots.list.queryOptions());
  const { data: view } = useQuery(chatQueries.view(RPC_CONTEXT, { botId: peer.id, conversationId }));

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {view ? (
        <MessageScrollerProvider>
          <RoomsPairView
            bots={bots}
            chat={chat}
            deliveryId={deliveryId}
            peer={peer}
            sender={sender}
            view={view}
          />
        </MessageScrollerProvider>
      ) : null}
    </div>
  );
}
