export const M034_CHANNEL = 'platform.m034.v1';
export const M034_MAX_MESSAGE_BYTES = 196608;
export function m034AnswerId(platformAttemptId: string): string {
  return 'm034-attempt-' + platformAttemptId;
}

export interface M034QuestionSpec {
  runtimeVersion: 'm034-v6';
  questionVersionId: string;
  definition: Record<string, unknown>;
}

export type M034FrameMessage = {
  channel: typeof M034_CHANNEL;
  nonce: string;
  type: 'ready' | 'initialized' | 'change' | 'error' | 'locale';
  payload: unknown;
};

// Source window and sandbox origin must also be checked by the caller.
export function parseM034FrameMessage(value: unknown, nonce: string): M034FrameMessage | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const message = value as Record<string, unknown>;
  if (message.channel !== M034_CHANNEL || message.nonce !== nonce || !/^[a-f0-9]{32}$/.test(nonce)) return null;
  if (!['ready', 'initialized', 'change', 'error', 'locale'].includes(String(message.type))) return null;
  if (message.type === 'locale' && message.payload !== 'en' && message.payload !== 'zh') return null;
  try {
    if (new TextEncoder().encode(JSON.stringify(message)).byteLength > M034_MAX_MESSAGE_BYTES) return null;
  } catch { return null; }
  if (message.type === 'change' && typeof message.payload !== 'string') return null;
  return message as unknown as M034FrameMessage;
}

export function isRetiredM034Demo(version: string | undefined): boolean {
  return version === 'fx-demo-a-vocal@1' || version === 'fx-demo-a-vocal@2';
}
