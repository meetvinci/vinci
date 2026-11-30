import type { NotificationServiceDeps, NotificationWebPushParams } from '../../types/notification.types';

export async function notificationActionWebPush({ store }: NotificationServiceDeps, params: NotificationWebPushParams): Promise<void> {
  const { deviceId, subscription, platform, url } = params;

  await store.devices.setWebPush({
    id: deviceId,
    webPush: subscription ? JSON.stringify({
      subscription,
      platform,
      url,
    }) : null,
  });
}
