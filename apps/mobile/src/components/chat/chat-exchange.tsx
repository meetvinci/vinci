import { m } from '@repo/i18n/client';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';

interface ChatExchangeOpenProps {
  senderId: string;
  recipientId: string;
  conversationId: number;
  deliveryId: number;
}

export function ChatExchangeOpen({ senderId, recipientId, conversationId, deliveryId }: ChatExchangeOpenProps) {
  const router = useRouter();

  return (
    <View className="-mt-1 items-start px-4 pb-3">
      <Button
        size="inline"
        variant="link"
        onPress={() => router.push({
          pathname: '/chat/[botId]/with/[peerId]',
          params: { botId: senderId, peerId: recipientId, conversationId, deliveryId },
        })}
      >
        {m.rooms_exchange_open()}
      </Button>
    </View>
  );
}
