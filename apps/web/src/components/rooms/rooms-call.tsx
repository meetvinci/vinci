import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { callClock } from '@repo/client/client';
import { useBotCall } from '@repo/client/web';
import { m } from '@repo/i18n/client';
import { BotAvatar } from '@repo/ui/bots/bot-avatar';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/cn';
import { RoomsChatApproval } from '@repo/ui/rooms/rooms-chat-approval';
import { match } from 'ts-pattern';
import IconMic from '~icons/lucide/mic';
import IconMicOff from '~icons/lucide/mic-off';
import IconPhone from '~icons/lucide/phone';
import IconPhoneOff from '~icons/lucide/phone-off';
import type { CallCaption, CallProblem } from '@repo/client/web';
import type { Bot, CallEndReason } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface RoomsCallProps {
  bot: Bot
  onClose: () => void
}

export function RoomsCall({ bot, onClose }: RoomsCallProps) {
  const call = useBotCall(bot.id);
  const { state } = call;
  const isEnded = state.phase === 'ended';

  const phase = match(state.phase)
    .with('starting', () => m.rooms_call_starting())
    .with('connecting', () => m.rooms_call_connecting())
    .with('live', () => m.rooms_call_title({ bot: bot.name }))
    .with('ended', () => m.rooms_call_ended())
    .exhaustive();

  const status = match({
    phase: state.phase,
    isMuted: call.isMuted,
    isBotSpeaking: call.isBotSpeaking,
  })
    .with({ phase: 'live', isBotSpeaking: true }, () => m.rooms_call_speaking({ bot: bot.name }))
    .with({ phase: 'live', isMuted: true }, () => m.rooms_call_muted())
    .with({ phase: 'live' }, () => m.rooms_call_listening())
    .otherwise(() => phase);

  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(open, details) => {
        if (details.reason === 'escape-key' && !isEnded) {
          details.cancel();

          return;
        }

        if (!open) {
          onClose();
        }
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Popup
          className="fixed inset-0 z-50 flex flex-col bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] outline-none data-open:animate-in data-open:fade-in-0 motion-reduce:animate-none"
        >
          <DialogPrimitive.Title className="sr-only">{m.rooms_call_title({ bot: bot.name })}</DialogPrimitive.Title>
          <div className="flex min-h-0 flex-1 flex-col items-center gap-6 overflow-y-auto px-4 py-8">
            <div className={cn('flex shrink-0 flex-col items-center gap-3 text-center', isEnded && 'mt-auto')}>
              <BotAvatar
                activity={state.activity === null ? 'idle' : 'working'}
                animate={call.isBotSpeaking || state.activity !== null}
                bot={bot}
                cheer={false}
                size={112}
              />
              <h2 className="text-xl font-semibold">{bot.name}</h2>
              <p className="text-sm text-muted-foreground">{status}</p>
              <p aria-live="polite" className="sr-only">{phase}</p>
              {state.liveAt === null ? null : (
                <time className="text-sm text-muted-foreground tabular-nums" dateTime={`PT${String(call.elapsedSeconds)}S`}>
                  {callClock(call.elapsedSeconds)}
                </time>
              )}
            </div>
            {isEnded ? (
              <RoomsCallEnd
                problem={state.problem}
                reason={state.reason}
                onAgain={call.retry}
                onClose={onClose}
                onReplace={call.replace}
              />
            ) : (
              <>
                {state.secondsLeft === null ? null : (
                  <output className="shrink-0 rounded-full bg-muted px-3 py-1 text-sm">{m.rooms_call_warning()}</output>
                )}
                <p aria-live="polite" className="min-h-5 shrink-0 text-sm text-muted-foreground">{state.activity ?? ''}</p>
                {call.approvals.length > 0 ? (
                  <div className="flex w-full max-w-md shrink-0 flex-col gap-3">
                    {call.approvals.map(({ approval, botName }) => (
                      <RoomsChatApproval
                        approval={approval}
                        botName={botName}
                        key={`${approval.botId}:${String(approval.id)}`}
                      />
                    ))}
                  </div>
                ) : null}
                <RoomsCallCaptions botName={bot.name} captions={state.captions} />
              </>
            )}
          </div>
          {isEnded ? null : (
            <div className="flex items-center justify-center gap-6 px-4 pt-2 pb-8">
              <RoomsCallControl label={call.isMuted ? m.rooms_call_unmute() : m.rooms_call_mute()}>
                <Button
                  aria-label={call.isMuted ? m.rooms_call_unmute() : m.rooms_call_mute()}
                  aria-pressed={call.isMuted}
                  disabled={state.phase === 'starting'}
                  size="icon-lg"
                  variant="secondary"
                  onClick={call.toggleMute}
                >
                  {call.isMuted ? <IconMicOff /> : <IconMic />}
                </Button>
              </RoomsCallControl>
              <RoomsCallControl label={m.rooms_call_end()}>
                <Button
                  aria-label={m.rooms_call_end()}
                  size="icon-lg"
                  variant="destructive"
                  onClick={call.end}
                >
                  <IconPhoneOff />
                </Button>
              </RoomsCallControl>
            </div>
          )}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

interface RoomsCallControlProps {
  label: string
  children: ReactNode
}

function RoomsCallControl({ label, children }: RoomsCallControlProps) {
  return (
    <div className="flex flex-col items-center gap-2">
      {children}
      <span aria-hidden className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

interface RoomsCallCaptionsProps {
  botName: string
  captions: CallCaption[]
}

function RoomsCallCaptions({ botName, captions }: RoomsCallCaptionsProps) {
  return (
    <section aria-label={m.rooms_call_captions()} className="flex min-h-16 w-full max-w-md flex-1 flex-col justify-end gap-2 overflow-hidden mask-t-from-85%">
      {captions.map((caption) => (
        <p className={cn('text-sm', caption !== captions.at(-1) && 'text-muted-foreground')} key={caption.id}>
          <span className="font-medium">{caption.speaker === 'bot' ? botName : m.rooms_call_you()}</span>
          {' '}
          {caption.text}
        </p>
      ))}
    </section>
  );
}

interface RoomsCallEndProps {
  reason: CallEndReason | null
  problem: CallProblem | null
  onAgain: () => void
  onReplace: () => void
  onClose: () => void
}

function RoomsCallEnd({ reason, problem, onAgain, onReplace, onClose }: RoomsCallEndProps) {
  const text = match({ problem, reason })
    .with({ problem: 'busy' }, () => m.rooms_call_busy())
    .with({ problem: 'limit' }, () => m.rooms_call_limit())
    .with({ problem: 'unavailable' }, () => m.rooms_call_unavailable())
    .with({ problem: 'denied' }, () => m.rooms_call_denied())
    .with({ problem: 'no_microphone' }, () => m.rooms_call_no_microphone())
    .with({ problem: 'microphone_failed' }, () => m.rooms_call_microphone_failed())
    .with({ problem: 'failed' }, () => m.rooms_call_failed())
    .with({ reason: 'goodbye' }, () => m.rooms_call_ended_goodbye())
    .with({ reason: 'limit' }, () => m.rooms_call_ended_limit())
    .with({ reason: 'daily_limit' }, () => m.rooms_call_ended_daily_limit())
    .with({ reason: 'lost' }, () => m.rooms_call_ended_lost())
    .with({ reason: 'replaced' }, () => m.rooms_call_ended_replaced())
    .with({ reason: 'disabled' }, () => m.rooms_call_ended_disabled())
    .with({ reason: 'failed' }, () => m.rooms_call_failed())
    .otherwise(() => m.rooms_call_ended_hangup());

  const canCallAgain = problem !== 'limit' && problem !== 'unavailable' && reason !== 'daily_limit' && reason !== 'disabled';

  return (
    <div className="mb-auto flex flex-col items-center gap-4 text-center">
      <p className={cn('max-w-sm text-sm', problem ? 'text-destructive' : 'text-muted-foreground')} role={problem ? 'alert' : 'status'}>{text}</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={onClose}
        >{m.rooms_call_back()}</Button>
        {match({ problem, canCallAgain })
          .with({ problem: 'busy' }, () => <Button size="sm" onClick={onReplace}>{m.rooms_call_replace()}</Button>)
          .with({ canCallAgain: true }, () => (
            <Button size="sm" onClick={onAgain}>
              <IconPhone />
              {m.rooms_call_again()}
            </Button>
          ))
          .otherwise(() => null)}
      </div>
    </div>
  );
}
