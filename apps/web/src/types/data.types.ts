import type { z } from 'zod';

export interface DataRequest<T extends z.ZodType> {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: object;
  schema: T;
  signal?: AbortSignal;
}

export interface DataProblemParams {
  error: Error | null;
  failed: string;
}
