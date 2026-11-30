import { notificationIsAudible } from './notification.utils';
import type { NotificationAudibleParams, NotificationServiceDeps } from '../../types/notification.types';

export async function notificationQueryAudible({ bots }: NotificationServiceDeps, { items }: NotificationAudibleParams) {
  const preferences = await bots.queries.preferences();

  return items.filter((item) => notificationIsAudible(preferences.get(item.botId), item));
}
