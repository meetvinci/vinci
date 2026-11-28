export const CALL_CLIENT = {
  channel: 'oai-events',
  captionLines: 4,
  lostGraceMs: 8000,
  tickMs: 250,
  noticeDetailChars: 80,
  level: {
    fftSize: 512,
    threshold: 0.02,
    holdMs: 700,
  },
} as const;
