import type { CredentialsService } from '../services/credentials/credentials.service';

export interface TranscriptionServiceParams {
  credentials: CredentialsService;
}

export type TranscriptionKeyListener = (isConfigured: boolean) => void;

export interface TranscriptionServiceDeps extends TranscriptionServiceParams {
  keyListeners: Set<TranscriptionKeyListener>;
}

export interface TranscriptionOwnsKeyParams {
  key: string;
}

export interface TranscriptionDriverParams {
  apiKey: string;
  file: File;
  extension: string;
}

export interface TranscriptionKey {
  apiKey: string | null;
}
