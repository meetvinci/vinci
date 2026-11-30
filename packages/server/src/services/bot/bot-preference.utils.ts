import { match, P } from 'ts-pattern';
import { BOT } from './bot.constants';
import type { BotPreferences, BotServiceDeps } from '../../types/bot.types';
import type { StoreBotPreference } from '../../types/store.types';

export function botPreferenceRecord(row: StoreBotPreference | undefined, now = Date.now()): BotPreferences {
  const mutedUntil = row?.mutedUntil ?? null;
  const isMuted = row?.isMuted === true && (mutedUntil === null || mutedUntil > now);

  return {
    isPinned: row?.isPinned ?? false,
    isHidden: row?.isHidden ?? false,
    rank: row?.rank ?? null,
    sectionId: row?.sectionId ?? null,
    isMuted,
    isFullyMuted: isMuted && row.isFullyMuted,
    mutedUntil,
    readThroughEntryId: row?.readThroughEntryId ?? 0,
    whenBusy: row?.whenBusy ?? null,
  };
}

export function botPreferenceNotify(deps: BotServiceDeps) {
  for (const listener of deps.changes) {
    listener();
  }
}

export function botPreferenceScheduleExpiry(deps: BotServiceDeps) {
  const now = Date.now();

  const mutedUntil = deps.store.preferences.list()
    .flatMap((preference) => (preference.isMuted && preference.mutedUntil !== null && preference.mutedUntil > now ? [preference.mutedUntil] : []));

  clearTimeout(deps.muteExpiry.timer);

  deps.muteExpiry.timer = match({ listeners: deps.changes.size, at: mutedUntil.length > 0 ? Math.min(...mutedUntil) : undefined })
    .with({ listeners: 0 }, () => undefined)
    .with({ at: P.number }, ({ at }) => setTimeout(() => {
      botPreferenceNotify(deps);
      botPreferenceScheduleExpiry(deps);
    }, Math.min(Math.max(0, at - Date.now()), BOT.maxTimerDelayMs)))
    .otherwise(() => undefined);
}
