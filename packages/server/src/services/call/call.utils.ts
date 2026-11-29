import { match, P } from 'ts-pattern';
import { RUNTIME_CLOCK } from '@repo/runtime/server';
import { callStoredDailyMinutes, callStoredMaxMinutes, callStoredUsage, callStoredVoice } from '../../types/call.types';
import { CALL_SERVICE } from './call.constants';
import { callPromptsApproval } from './call.prompts';
import type * as CallTypes from '../../types/call.types';
import type { SettingsService } from '../settings/settings.service';
import type { CallEvent } from '@repo/contracts/universal';

export async function callStoredSettings(settings: SettingsService) {
  const records = new Map((await settings.queries.get({
    keys: [CALL_SERVICE.allowedSetting, CALL_SERVICE.maxMinutesSetting, CALL_SERVICE.dailyMinutesSetting, CALL_SERVICE.voiceSetting],
  })).map(({ key, value }) => [key, value]));

  return {
    isAllowed: records.get(CALL_SERVICE.allowedSetting) === 'true',
    maxMinutes: callStoredMaxMinutes.parse(records.get(CALL_SERVICE.maxMinutesSetting)),
    dailyMinutes: callStoredDailyMinutes.parse(records.get(CALL_SERVICE.dailyMinutesSetting)),
    voice: callStoredVoice.parse(records.get(CALL_SERVICE.voiceSetting)),
  };
}

export async function callUsageToday(settings: SettingsService, at: number): Promise<CallTypes.CallUsage> {
  const stored = await settings.queries.get({ keys: [CALL_SERVICE.usageSetting, RUNTIME_CLOCK.timezoneSetting] });
  const records = new Map(stored.map(({ key, value }) => [key, value]));
  const day = callDay(at, records.get(RUNTIME_CLOCK.timezoneSetting));
  const usage = callStoredUsage.safeParse(records.get(CALL_SERVICE.usageSetting)).data;

  return match(usage)
    .with({ day }, (today) => today)
    .otherwise(() => ({ day, seconds: 0 }));
}

function callDay(at: number, timezone: string | undefined) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone ?? 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(at);
  } catch {
    return new Date(at).toISOString().slice(0, 10);
  }
}

export function callEmit(call: CallTypes.CallLive, event: CallEvent) {
  for (const listener of call.listeners) {
    listener(event);
  }
}

export function callListen(call: CallTypes.CallLive, listener: (event: CallEvent) => void) {
  clearTimeout(call.unwatched);
  call.listeners.add(listener);

  return () => {
    match(call.listeners.delete(listener) && call.listeners.size === 0 && !call.aborts.signal.aborted)
      .with(true, () => {
        clearTimeout(call.unwatched);
        call.unwatched = setTimeout(call.onUnwatched, CALL_SERVICE.unwatchedMs);
      })
      .with(false, () => undefined)
      .exhaustive();
  };
}

export function callApprovalKey(botId: string, approvalId: number) {
  return `${botId}:${String(approvalId)}`;
}

export function callConversationKey(botId: string, conversationId: number) {
  return `${botId}@${String(conversationId)}`;
}

export function callNoticeSpeak(call: CallTypes.CallLive, key: string, sentence?: string) {
  const approval = call.approvals.get(key);

  if (!approval || approval.isSpoken || call.aborts.signal.aborted) {
    return false;
  }

  approval.sentence = sentence ?? approval.sentence;
  approval.isSpoken = true;
  call.sideband.send({
    type: 'session.instructions.append',
    delegation_id: null,
    content: callPromptsApproval({
      sentence: approval.sentence,
      consultedName: approval.botId === call.botId ? null : approval.botName,
    }),
  });

  return true;
}

export function callCaption(call: CallTypes.CallLive, speaker: CallTypes.CallLine['speaker'], delta: string) {
  const last = call.lines.at(-1);

  const line = match(last)
    .with({ speaker }, (current) => current)
    .otherwise(() => {
      const created = { speaker, text: '' };
      call.lines.push(created);

      return created;
    });

  line.text += delta;
  callEmit(call, {
    type: 'caption',
    speaker,
    text: line.text.trim(),
  });
}

export function callHeardBefore(call: CallTypes.CallLive, offsetMs: number) {
  const until = offsetMs + CALL_SERVICE.heardLeadMs;

  const text = call.heard
    .filter(({ startMs }) => startMs >= call.heardUntilMs && startMs < until)
    .map(({ text: delta }) => delta)
    .join('')
    .trim();

  call.heardUntilMs = Math.max(call.heardUntilMs, until);

  return text;
}

export function callTranscript(lines: CallTypes.CallLine[], botName: string) {
  const text = lines
    .filter(({ text: line }) => line.trim())
    .map(({ speaker, text: line }) => `${match(speaker).with('person', () => 'Person').with('bot', () => `${botName} (voice)`).exhaustive()}: ${line.trim()}`)
    .join('\n');

  return match(text.length > CALL_SERVICE.transcriptMaxChars)
    .with(true, () => `[earlier part left out]\n${text.slice(-CALL_SERVICE.transcriptMaxChars)}`)
    .with(false, () => text || '[nothing was said]')
    .exhaustive();
}

export function callSpokenCut(text: string) {
  const head = text.slice(0, CALL_SERVICE.spokenMaxChars);
  const end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('.\n'), head.lastIndexOf('? '), head.lastIndexOf('! '));

  return match(end)
    .with(P.number.gt(CALL_SERVICE.spokenMaxChars / 2), (at) => head.slice(0, at + 1))
    .otherwise(() => head);
}

export function callLanguage(locale: string | undefined) {
  try {
    return locale ? new Intl.DisplayNames(['en'], { type: 'language' }).of(locale) ?? null : null;
  } catch {
    return null;
  }
}

export function callApprovalOutcome({ isApproved, isWaiting }: CallTypes.CallApprovalOutcomeParams) {
  return match({ isApproved, isWaiting })
    .with({ isApproved: true }, () => 'approved')
    .with({ isApproved: false }, () => 'declined')
    .with({ isWaiting: true }, () => 'still waiting for an answer')
    .otherwise(() => 'nobody answered in time, so it did not run');
}

export function callApprovalSentence({ tool, serverName }: { tool: string; serverName: string | null }) {
  const words = tool.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();

  return match(serverName)
    .with(P.string, (server) => `use ${words} on ${server}`)
    .otherwise(() => `use ${words}`);
}

export function callCap(text: string, maxChars: number) {
  const trimmed = text.trim();

  return match(trimmed.length > maxChars)
    .with(true, () => `${trimmed.slice(0, maxChars)}…`)
    .with(false, () => trimmed)
    .exhaustive();
}
