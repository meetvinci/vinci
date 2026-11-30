import { notificationWebPushStored } from '../../types/notification.types';
import type { NotificationPushDevice, NotificationServiceDeps } from '../../types/notification.types';

export async function notificationQueryDevices({ store }: NotificationServiceDeps): Promise<NotificationPushDevice[]> {
  return store.devices.list()
    .filter((device) => device.pushToken !== null || device.webPush !== null)
    .map(({ id, pushToken, pushUrl, webPush }) => ({
      id,
      pushToken,
      pushUrl,
      webPush: webPush ? notificationWebPushStored.safeParse(JSON.parse(webPush)).data ?? null : null,
    }));
}
