import { z } from 'zod';
import type { ORPCError } from '@orpc/client';

export type ErrorsCause = ErrorOptions['cause'];

export interface ErrorsDefinition {
  message: string;
  status?: number;
  data?: z.ZodType<object>;
  internal?: string;
  reportable?: boolean;
}

export type ErrorsSchemaData<S extends ErrorsDefinition> = S extends { data: z.ZodType<infer D> } ? D : Record<string, never>;

export interface ErrorsThrowOptions {
  internal?: string;
  cause?: ErrorsCause;
}

export interface ErrorsInstance<TCode extends string = string, TData = object> {
  readonly code: TCode;
  readonly message: string;
  readonly data: TData;
  readonly reportable: boolean;
  readonly internal: string;
  readonly cause?: ErrorsCause;
}

export type ErrorsClass<K extends string, S extends ErrorsDefinition> = new (
  input?: S extends { data: z.ZodType } ? ErrorsSchemaData<S> & ErrorsThrowOptions : ErrorsThrowOptions | undefined,
) => ORPCError<K, ErrorsSchemaData<S>> & ErrorsInstance<K, ErrorsSchemaData<S>>;

export const errorSchemas = {
  UNAUTHORIZED: { message: 'You must be logged in', status: 401, reportable: false },
  FORBIDDEN: { message: 'Insufficient permissions', status: 403, reportable: false },
  TEAM_MANAGED: { message: 'Your admin manages this', status: 403, reportable: false },
  CONFLICT: { message: 'Busy right now, try again shortly', status: 409, reportable: false },
  PROTOCOL_MISMATCH: {
    message: 'Client and server protocol versions do not match',
    status: 400,
    data: z.object({ supportedVersion: z.number().int().positive(), receivedVersion: z.string().nullable() }),
    reportable: false,
  },
  SERVER_MISMATCH: { message: 'This address belongs to a different server', status: 409, reportable: false },
  SERVER_UNREACHABLE: { message: "Can't reach your server", status: 503, reportable: false },
  ACCOUNTS_UNAVAILABLE: { message: "Can't reach the login accounts service", status: 502, reportable: false },
  DATA_REFUSED: {
    message: 'The change was refused',
    status: 422,
    data: z.object({
      status: z.number().int(),
      reason: z.string().nullable(),
      path: z.string().optional(),
      fields: z.array(z.object({ table: z.string(), field: z.string() })).optional(),
    }),
    reportable: false,
  },
  SANDBOX_UNAVAILABLE: {
    message: 'Bot tools are off: the sandbox where they run is not running, and they never run anywhere else. Ask your admin to check it (bun deploy.ts status on the server).',
    status: 503,
    reportable: false,
  },
  DISK_FULL: {
    message: "Your bots' disk is full. Delete files your bots no longer need, or ask your admin for more room.",
    status: 507,
    reportable: false,
  },
  TRANSCRIPTION_FAILED: {
    message: "Couldn't transcribe the recording",
    status: 502,
    data: z.object({ reason: z.enum(['unavailable', 'rejected', 'failed']) }),
    reportable: false,
  },
  SPEECH_FAILED: {
    message: "Couldn't read the reply aloud",
    status: 502,
    data: z.object({ reason: z.enum(['unavailable', 'rejected', 'tooLong', 'failed']) }),
    reportable: false,
  },
  CALL_NOT_AVAILABLE: { message: 'Calls are not available', status: 409, reportable: false },
  CALL_BUSY: { message: 'Already in a call', status: 409, reportable: false },
  CALL_LIMIT_REACHED: { message: 'No call minutes left today', status: 403, reportable: false },
  CALL_FAILED: {
    message: "Couldn't start the call",
    status: 502,
    data: z.object({ reason: z.enum(['rejected', 'failed']) }),
    reportable: false,
  },

  NOT_FOUND: { message: 'Resource not found', status: 404, data: z.object({ resource: z.string().optional(), resourceId: z.union([z.string(), z.number()]).optional() }), reportable: false },
  VALIDATION_ERROR: {
    message: 'Validation failed',
    status: 422,
    data: z.object({
      fields: z.record(
        z.string(),
        z.object({
          message: z.string(),
          args: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
        }),
      ),
    }),
    reportable: false,
  },
  RATE_LIMITED: { message: 'Too many requests', status: 429, data: z.object({ retryAfter: z.number() }), reportable: false },

  INTERNAL_ERROR: { message: 'Unexpected error', status: 500, reportable: true },
} as const satisfies Record<string, ErrorsDefinition>;

export type ErrorsSchemas = typeof errorSchemas;

export type ErrorsCode = keyof ErrorsSchemas;

export const errorsCauseMessageSchema = z.string();
