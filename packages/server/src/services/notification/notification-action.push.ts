import type { NotificationPushParams, NotificationServiceDeps } from '../../types/notification.types';

export async function notificationActionPush({ store }: NotificationServiceDeps, { deviceId, token, url }: NotificationPushParams): Promise<void> {
  await store.devices.setPush({
    id: deviceId,
    pushToken: token,
    pushUrl: url,
  });
}
