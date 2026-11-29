import { useEffect } from 'react';
import { chatExchangeMessages } from '../services/chat/chat-exchange.utils';
import type { ChatExchangeParams } from '../types/chat.types';

export function useChatExchange({ messages, older, askerId, deliveryId }: ChatExchangeParams) {
  const exchange = chatExchangeMessages(messages, { askerId, deliveryId });
  const isMissing = exchange.length === 0 && older.isEnabled;
  const { isLoading, onLoad } = older;

  useEffect(() => {
    if (isMissing && !isLoading) {
      onLoad();
    }
  }, [isMissing, isLoading, onLoad]);

  return {
    messages: exchange,
    isLoading: isMissing,
    isLatest: exchange.length > 0 && exchange.at(-1) === messages.at(-1),
  };
}
