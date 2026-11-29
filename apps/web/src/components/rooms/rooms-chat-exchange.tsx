import { useRpc } from '@repo/client/react';
import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { RoomsHistoryPane } from '@/components/rooms/rooms-history-pane';
import { useSectionScope } from '@/hooks/use-section-scope';
import { roomsPairLink } from '@/services/rooms/rooms.client';

interface RoomsChatExchangeOpenProps {
  senderId: string
  recipientId: string
  conversationId: number
  deliveryId: number
  isReceived: boolean
}

export function RoomsChatExchangeOpen({ senderId, recipientId, conversationId, deliveryId, isReceived }: RoomsChatExchangeOpenProps) {
  const { rpc } = useRpc();
  const { isAdmin } = useSectionScope();
  const [isOpen, setIsOpen] = useState(false);
  const { data: bots } = useSuspenseQuery(rpc.bots.list.queryOptions());
  const sender = bots.find((item) => item.id === senderId);
  const recipient = bots.find((item) => item.id === recipientId);

  if (!recipient || (!isAdmin && !sender)) {
    return null;
  }

  const link = sender && roomsPairLink({
    sender,
    peer: recipient,
    conversationId,
    deliveryId,
    isReceived,
  });

  return (
    <div className="-mt-1 px-2 pb-2">
      {isAdmin || !link ? (
        <Button
          size="xs"
          variant="link"
          onClick={() => setIsOpen(true)}
        >{m.rooms_exchange_open()}</Button>
      ) : (
        <Button
          asChild
          size="xs"
          variant="link"
        >
          <Link {...link}>{m.rooms_exchange_open()}</Link>
        </Button>
      )}
      {isOpen ? (
        <RoomsHistoryPane
          bot={recipient}
          botId={recipient.id}
          conversationId={conversationId}
          exchange={{ askerId: senderId, deliveryId }}
          name={recipient.name}
          onOpenChange={setIsOpen}
        />
      ) : null}
    </div>
  );
}
