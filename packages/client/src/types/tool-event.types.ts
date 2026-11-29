import type { ToolExchange } from './tool.types';
import type { ToolCallRoutine, ToolCallTodo } from '@repo/contracts/universal';

export type ToolEventRoutineAction = 'create' | 'update' | 'run' | 'remove';

export type ToolEventTodoAction = 'create' | 'update' | 'complete' | 'remove';

export type ToolEventBotAction = 'create' | 'update' | 'models';

export type ToolEventIcon =
  | 'alarm-clock-plus'
  | 'alarm-clock'
  | 'alarm-clock-check'
  | 'alarm-clock-off'
  | 'list-plus'
  | 'list-todo'
  | 'circle-check'
  | 'list-x';

export type ToolEventSource =
  | { kind: 'exchange' }
  | { kind: 'routine'; action: ToolEventRoutineAction }
  | { kind: 'todo'; action: Exclude<ToolEventTodoAction, 'complete'> }
  | { kind: 'bot'; action: ToolEventBotAction };

export interface ToolEventExchange {
  kind: 'exchange';
  key: string;
  exchange: ToolExchange;
}

export interface ToolEventRoutine {
  kind: 'routine';
  key: string;
  action: ToolEventRoutineAction;
  icon: ToolEventIcon;
  routine: ToolCallRoutine;
}

export interface ToolEventTodo {
  kind: 'todo';
  key: string;
  action: ToolEventTodoAction;
  icon: ToolEventIcon;
  todo: ToolCallTodo;
}

export interface ToolEventBot {
  kind: 'bot';
  key: string;
  action: ToolEventBotAction;
  botId: string;
  name: string | undefined;
}

export type ToolEvent = ToolEventExchange | ToolEventRoutine | ToolEventTodo | ToolEventBot;
