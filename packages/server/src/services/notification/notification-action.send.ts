import { AVATAR } from '@repo/contracts/universal';
import { log } from '@repo/logger/server';
import { notificationExpoTickets } from '../../types/notification.types';
import { NOTIFICATION } from './notification.constants';
import { notificationBody, notificationTtlSeconds } from './notification.utils';
import type { NotificationSendParams, NotificationServiceDeps } from '../../types/notification.types';

export async function notificationActionSend(
  { bots, store }: NotificationServiceDeps,
  { deviceId, token, url, items }: NotificationSendParams,
): Promise<boolean> {
  const byId = new Map((await bots.queries.list()).map((bot) => [bot.id, bot]));

  const messages = items.map((item) => ({
    to: token,
    title: byId.get(item.botId)?.name,
    body: notificationBody(item),
    sound: 'default',
    ttl: notificationTtlSeconds(item, Date.now()),
    mutableContent: true,
    data: {
      botId: item.botId,
      conversationId: item.conversationId,
      avatar: url ? new URL(`${AVATAR.pathPrefix}bots/${item.botId}.png?v=${byId.get(item.botId)?.updatedAt ?? 0}`, url).toString() : undefined,
    },
  }));

  try {
    const response = await fetch(NOTIFICATION.expoUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(messages),
    });

    if (!response.ok) {
      log.warn({ tag: 'notification', message: `Expo push failed with status ${response.status}` });

      return false;
    }

    const tickets = notificationExpoTickets.safeParse(await response.json().catch(() => null)).data?.data ?? [];
    const isGone = tickets.some((ticket) => ticket.details?.error === NOTIFICATION.expoGoneError);

    if (isGone) {
      await store.devices.setPush({
        id: deviceId,
        pushToken: null,
        pushUrl: null,
      });
      log.info({ tag: 'notification', message: `Removed the unregistered push token of device ${deviceId}` });
    }

    return isGone;
  } catch (error) {
    log.warn({
      tag: 'notification',
      message: 'Expo push could not be sent',
      error,
    });

    return false;
  }
}
