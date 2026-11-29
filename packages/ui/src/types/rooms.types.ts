import type { Bot } from '@repo/contracts/universal';

export interface RoomsPairLinkParams {
  sender: Pick<Bot, 'handle'>;
  peer: Pick<Bot, 'handle'>;
  conversationId: number;
  deliveryId: number;
  isReceived: boolean;
}

export type RoomsDetailsPage = 'todos' | 'routines' | 'media';
