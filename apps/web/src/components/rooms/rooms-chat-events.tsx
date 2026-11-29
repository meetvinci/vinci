import { chatExchangeText } from '@repo/client/client';
import { useRpc } from '@repo/client/react';
import { m } from '@repo/i18n/client';
import { Event, EventBody, EventContent, EventLabel, EventLine, EventList, EventName, EventTrigger } from '@repo/ui/ai/event';
import { Response } from '@repo/ui/ai/response';
import { BotMention } from '@repo/ui/bots/bot-mention';
import { useSidebar } from '@repo/ui/sidebar';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { match } from 'ts-pattern';
import { RoomsChatExchangeOpen } from '@/components/rooms/rooms-chat-exchange';
import { useSectionScope } from '@/hooks/use-section-scope';
import IconAlarmClock from '~icons/lucide/alarm-clock';
import IconAlarmClockCheck from '~icons/lucide/alarm-clock-check';
import IconAlarmClockOff from '~icons/lucide/alarm-clock-off';
import IconAlarmClockPlus from '~icons/lucide/alarm-clock-plus';
import IconCircleCheck from '~icons/lucide/circle-check';
import IconListPlus from '~icons/lucide/list-plus';
import IconListTodo from '~icons/lucide/list-todo';
import IconListX from '~icons/lucide/list-x';
import type * as ClientTypes from '@repo/client/client';
import type { Bot } from '@repo/contracts/universal';
import type { ComponentType, ReactNode, SVGProps } from 'react';

const ROOMS_CHAT_EVENTS_ICONS = {
  'alarm-clock-plus': IconAlarmClockPlus,
  'alarm-clock': IconAlarmClock,
  'alarm-clock-check': IconAlarmClockCheck,
  'alarm-clock-off': IconAlarmClockOff,
  'list-plus': IconListPlus,
  'list-todo': IconListTodo,
  'circle-check': IconCircleCheck,
  'list-x': IconListX,
} satisfies Record<ClientTypes.ToolEventIcon, ComponentType<SVGProps<SVGSVGElement>>>;

interface RoomsChatEventsLineProps {
  label: string
  isDeleted?: boolean
  children: ReactNode
}

function RoomsChatEventsLine({ label, isDeleted = false, children }: RoomsChatEventsLineProps) {
  return (
    <EventLine>
      <EventLabel>{label}</EventLabel>
      {children}
      {isDeleted ? <EventLabel>{m.rooms_event_deleted()}</EventLabel> : null}
    </EventLine>
  );
}

interface RoomsChatEventsPanelLinkProps {
  handle: string
  panel: 'routines' | 'todos'
  children: ReactNode
}

function RoomsChatEventsPanelLink({ handle, panel, children }: RoomsChatEventsPanelLinkProps) {
  const { isMobile, setOpen, setOpenMobile } = useSidebar();

  return (
    <Link
      params={{ handle }}
      to={panel === 'routines' ? '/rooms/direct/$handle/routines' : '/rooms/direct/$handle/todos'}
      onClick={() => (isMobile ? setOpenMobile(true) : setOpen(true))}
    >
      {children}
    </Link>
  );
}

interface RoomsChatEventsExchangeProps {
  exchange: ClientTypes.ToolExchange
  senderId: string
}

function RoomsChatEventsExchange({ exchange, senderId }: RoomsChatEventsExchangeProps) {
  const { rpc } = useRpc();
  const { data: bots } = useSuspenseQuery(rpc.bots.list.queryOptions());
  const peer = bots.find((item) => item.id === exchange.peerId);

  if (!peer) {
    return null;
  }

  return (
    <Event hasPreview>
      <EventTrigger status={exchange.isRunning ? 'running' : undefined}>
        <EventLabel>{exchange.mode === 'ask' ? m.rooms_exchange_asked() : m.rooms_pair_messaged()}</EventLabel>
        <BotMention animate={exchange.isRunning} bot={peer} />
      </EventTrigger>
      <EventContent>
        <EventBody variant="markdown">
          <Response>{chatExchangeText(exchange)}</Response>
        </EventBody>
        {exchange.conversationId !== undefined && exchange.deliveryId !== undefined ? (
          <RoomsChatExchangeOpen
            conversationId={exchange.conversationId}
            deliveryId={exchange.deliveryId}
            isReceived={false}
            recipientId={peer.id}
            senderId={senderId}
          />
        ) : null}
      </EventContent>
    </Event>
  );
}

interface RoomsChatEventsRoutineProps {
  event: ClientTypes.ToolEventRoutine
  senderId: string
  sender: Bot | undefined
}

function RoomsChatEventsRoutine({ event, senderId, sender }: RoomsChatEventsRoutineProps) {
  const { rpc } = useRpc();
  const { isAdmin } = useSectionScope();

  const routines = useQuery({
    ...rpc.routines.list.queryOptions({ input: { botId: senderId } }),
    staleTime: 0,
    enabled: !isAdmin,
  });

  const isRemoved = event.action === 'remove';
  const isDeleted = !isRemoved && routines.isSuccess && routines.isFetchedAfterMount && !routines.data.some((routine) => routine.id === event.routine.id);

  const label = match(event.action)
    .with('create', () => m.rooms_event_routine_create())
    .with('update', () => m.rooms_event_routine_update())
    .with('run', () => m.rooms_event_routine_run())
    .with('remove', () => m.rooms_event_routine_remove())
    .exhaustive();

  const Icon = ROOMS_CHAT_EVENTS_ICONS[event.icon];

  const chip = <EventName icon={<Icon />}>{event.routine.name}</EventName>;

  return (
    <RoomsChatEventsLine isDeleted={isDeleted} label={label}>
      {sender && !isRemoved && !isDeleted ? <RoomsChatEventsPanelLink handle={sender.handle} panel="routines">{chip}</RoomsChatEventsPanelLink> : chip}
    </RoomsChatEventsLine>
  );
}

interface RoomsChatEventsTodoProps {
  event: ClientTypes.ToolEventTodo
  senderId: string
  sender: Bot | undefined
}

function RoomsChatEventsTodo({ event, senderId, sender }: RoomsChatEventsTodoProps) {
  const { rpc } = useRpc();
  const { isAdmin } = useSectionScope();

  const todos = useQuery({
    ...rpc.todos.list.queryOptions({ input: { botId: senderId } }),
    staleTime: 0,
    enabled: !isAdmin,
  });

  const isRemoved = event.action === 'remove';
  const isDeleted = !isRemoved && todos.isSuccess && todos.isFetchedAfterMount && !todos.data.some((todo) => todo.id === event.todo.id);

  const label = match(event.action)
    .with('create', () => m.rooms_event_todo_create())
    .with('update', () => m.rooms_event_todo_update())
    .with('complete', () => m.rooms_event_todo_complete())
    .with('remove', () => m.rooms_event_todo_remove())
    .exhaustive();

  const Icon = ROOMS_CHAT_EVENTS_ICONS[event.icon];

  const chip = <EventName icon={<Icon />}>{event.todo.title}</EventName>;

  return (
    <RoomsChatEventsLine isDeleted={isDeleted} label={label}>
      {sender && !isRemoved && !isDeleted ? <RoomsChatEventsPanelLink handle={sender.handle} panel="todos">{chip}</RoomsChatEventsPanelLink> : chip}
    </RoomsChatEventsLine>
  );
}

interface RoomsChatEventsBotProps {
  event: ClientTypes.ToolEventBot
}

function RoomsChatEventsBot({ event }: RoomsChatEventsBotProps) {
  const { rpc } = useRpc();
  const { isAdmin } = useSectionScope();
  const bots = useQuery({ ...rpc.bots.list.queryOptions(), staleTime: 0 });
  const bot = bots.data?.find((item) => item.id === event.botId);
  const isDeleted = bots.isSuccess && bots.isFetchedAfterMount && !bot;

  const label = match(event.action)
    .with('create', () => m.rooms_event_bot_create())
    .with('update', () => m.rooms_event_bot_update())
    .with('models', () => m.rooms_event_bot_models())
    .exhaustive();

  const name = bot?.name ?? event.name;

  if (name === undefined) {
    return null;
  }

  const chip = <BotMention bot={bot ?? { name }} />;

  return (
    <RoomsChatEventsLine isDeleted={isDeleted} label={label}>
      {bot && !isAdmin ? <Link params={{ handle: bot.handle }} to="/rooms/direct/$handle">{chip}</Link> : chip}
    </RoomsChatEventsLine>
  );
}

interface RoomsChatEventsProps {
  events: ClientTypes.ToolEvent[]
  senderId: string
}

export function RoomsChatEvents({ events, senderId }: RoomsChatEventsProps) {
  const { rpc } = useRpc();
  const { isAdmin } = useSectionScope();
  const { data: bots } = useSuspenseQuery(rpc.bots.list.queryOptions());
  const sender = isAdmin ? undefined : bots.find((item) => item.id === senderId);

  return (
    <EventList>
      {events.map((event) => match(event)
        .with({ kind: 'exchange' }, ({ key, exchange }) => (
          <RoomsChatEventsExchange
            exchange={exchange}
            key={key}
            senderId={senderId}
          />
        ))
        .with({ kind: 'routine' }, (routine) => (
          <RoomsChatEventsRoutine
            event={routine}
            key={routine.key}
            sender={sender}
            senderId={senderId}
          />
        ))
        .with({ kind: 'todo' }, (todo) => (
          <RoomsChatEventsTodo
            event={todo}
            key={todo.key}
            sender={sender}
            senderId={senderId}
          />
        ))
        .with({ kind: 'bot' }, (bot) => <RoomsChatEventsBot event={bot} key={bot.key} />)
        .exhaustive())}
    </EventList>
  );
}
