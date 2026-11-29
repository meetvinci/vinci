import { z } from 'zod';
import { userId } from './user.types';

const provisionerState = z.enum(['running', 'starting', 'stopped', 'unknown']);

export const provisionerStates = z.object({ states: z.record(userId, provisionerState) });

export const provisionerReply = z.looseObject({});

export const provisionerRemoved = z.object({ removed: z.boolean() });

export type ProvisionerState = z.infer<typeof provisionerState>;

export interface ProvisionerServiceParams {
  url: string | undefined;
  token: string | undefined;
}

export interface ProvisionerConfig {
  url: string;
  token: string;
}

export interface ProvisionerServiceDeps {
  config: ProvisionerConfig | null;
}

export interface ProvisionerApplyParams {
  id?: string;
}

export interface ProvisionerRequest<T extends z.ZodType> {
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  body?: object;
  schema: T;
  timeoutMs?: number;
}
