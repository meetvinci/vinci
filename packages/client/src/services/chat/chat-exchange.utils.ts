import { m } from '@repo/i18n/client';
import { match } from 'ts-pattern';
import { CHAT } from './chat.constants';
import type * as ChatTypes from '../../types/chat.types';

export function chatExchangeMessages(messages: ChatTypes.ChatMessage[], { askerId, deliveryId }: ChatTypes.ChatExchangeScope): ChatTypes.ChatMessage[] {
  const start = messages.findIndex((message) => match(message.parts.at(0))
    .with({ type: 'data-peerMessage' }, ({ data }) => data.fromBotId === askerId && data.deliveryId === deliveryId)
    .otherwise(() => false));

  const end = messages.findIndex((message, index) => index > start && (message.role === 'user' || message.parts.at(0)?.type === 'data-peerMessage'));

  return start === -1 ? [] : messages.slice(start, end === -1 ? undefined : end);
}

export function chatExchangeText({ request, answer }: ChatTypes.ChatExchangeTextParams): string {
  const asked = request?.trim() ?? '';
  const line = asked.replace(/\s+/gu, ' ');
  const excerpt = line.length > CHAT.exchangeRequestMaxLength ? `${line.slice(0, CHAT.exchangeRequestMaxLength - 1).trimEnd()}…` : line;
  const quote = answer === undefined ? asked.split('\n').map((text) => `> ${text}`).join('\n') : `> ${excerpt}`;

  return `${asked ? `${quote}\n\n` : ''}${answer ?? (answer === null ? `*${m.rooms_exchange_unanswered()}*` : '')}`.trim();
}
