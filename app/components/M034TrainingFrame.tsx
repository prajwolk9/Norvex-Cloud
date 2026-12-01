"use client";

import { useEffect, useRef, useState } from 'react';
import { useSiteLanguage } from '../useSiteLanguage';
import { M034_FRAME_RUNTIME } from '@/lib/m034/frame-runtime';
import { M034_CHANNEL, M034_MAX_MESSAGE_BYTES, m034AnswerId, parseM034FrameMessage, type M034QuestionSpec } from '@/lib/m034/protocol';

export default function M034TrainingFrame({
  spec, attemptId, value, readOnly, disabled, onChange, assessmentId,
}: {
  spec: M034QuestionSpec;
  attemptId: string;
  value: string;
  readOnly: boolean;
  disabled?: boolean;
  assessmentId?: string;
  onChange?: (answer: string) => void;
}) {
  const { language, setLanguage } = useSiteLanguage('en');
  const [loadCount, setLoadCount] = useState(0);
  const t = (en: string, zh: string) => language === 'en' ? en : zh;
  const frame = useRef<HTMLIFrameElement>(null);
  const sessionKey = `${attemptId}:${spec.questionVersionId}:${readOnly ? 'readonly' : 'draft'}:${loadCount}`;
  const [status, setStatus] = useState({ key: '', ready: false, error: '' });
  const error = status.key === sessionKey ? status.error : '';
  const ready = status.key === sessionKey && status.ready;
  const latest = useRef({ spec, value, readOnly, disabled, onChange, language, setLanguage });
  useEffect(() => { latest.current = { spec, value, readOnly, disabled, onChange, language, setLanguage }; }, [spec, value, readOnly, disabled, onChange, language, setLanguage]);
  const lastSent = useRef('');
  const refresh = useRef<(() => void) | null>(null);
  const postLocale = useRef<((language: 'en' | 'zh') => void) | null>(null);

  useEffect(() => {
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    let initialized = false;
    const abort = new AbortController();
    let audio: Promise<Blob | null> | undefined;
    const post = (type: string, payload: unknown) => frame.current?.contentWindow?.postMessage({
      channel: M034_CHANNEL, nonce, type, payload,
    }, '*'); // The iframe has an opaque origin. Window/nonce bind the reply.
    const loadAudio = () => {
      const definition = latest.current.spec.definition;
      if (definition.fixture === true) return Promise.resolve(null);
      const media = Array.isArray(definition.media) ? definition.media[0] : null;
      if (!media || typeof media.mediaId !== 'string') return Promise.reject(new Error('audio'));
      const path = assessmentId
        ? '/assessments/' + encodeURIComponent(assessmentId) + '/m034-audio/'
        : '/admin/m034/audio/';
      return fetch('/api/platform' + path + encodeURIComponent(media.mediaId), {
        cache: 'no-store', credentials: 'same-origin', signal: abort.signal,
      }).then(response => {
        if (!response.ok || response.headers.get('content-type') !== 'audio/mpeg') throw new Error('audio');
        return response.blob();
      });
    };
    lastSent.current = '';
    const origin = window.location.origin;
    const init = async () => {
      try {
        const audioBlob = await (audio ??= loadAudio());
        if (abort.signal.aborted) return;
        const state = latest.current;
        let answer: unknown = null;
        if (state.value) {
          try { answer = JSON.parse(state.value); }
          catch { setStatus({key:sessionKey,ready:false,error:'saved'}); return; }
        }
        post('init', { question: state.spec.definition, attemptId: m034AnswerId(attemptId),
          answer, readOnly: state.readOnly, audioBlob, language: state.language });
      } catch {
        if (!abort.signal.aborted) setStatus({key:sessionKey,ready:false,error:'audio'});
      }
    };
    refresh.current = () => { if (initialized) void init(); };
    postLocale.current = (next) => { if (initialized) post('locale', next); };
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== 'null') return;
      const message = parseM034FrameMessage(event.data, nonce);
      if (!message) return;
      if (message.type === 'ready') { void init(); return; }
      if (message.type === 'locale') {
        if (initialized && (message.payload === 'en' || message.payload === 'zh')) latest.current.setLanguage(message.payload);
        return;
      }
      if (message.type === 'initialized') { initialized = true; setStatus({key:sessionKey,ready:true,error:''}); return; }
      if (message.type === 'error') { setStatus({key:sessionKey,ready:false,error:'workspace'}); return; }
      const state = latest.current;
      if (!initialized || state.readOnly || state.disabled || !state.onChange || typeof message.payload !== 'string') return;
      try {
        const answer = JSON.parse(message.payload) as Record<string, unknown>;
        if (answer.attemptId !== m034AnswerId(attemptId) || answer.questionVersionId !== state.spec.questionVersionId || answer.sealed === true) return;
        if (new TextEncoder().encode(message.payload).byteLength > M034_MAX_MESSAGE_BYTES) return;
        lastSent.current = message.payload;
        state.onChange(message.payload);
      } catch { setStatus({key:sessionKey,ready:true,error:'answer'}); }
    };
    window.addEventListener('message', receive);
    if (frame.current) frame.current.srcdoc = M034_FRAME_RUNTIME.replace('__M034_CHANNEL__', nonce).replace('__M034_PARENT__', origin.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'));
    return () => { abort.abort(); window.removeEventListener('message', receive); refresh.current = null; postLocale.current = null; };
  }, [attemptId, assessmentId, sessionKey]);

  useEffect(() => {
    // External conflict recovery or server normalization reloads the saved
    // snapshot. An ordinary radio click keeps this iframe and its scroll intact.
    if (value && value !== lastSent.current) refresh.current?.();
  }, [value]);

  useEffect(() => { postLocale.current?.(language); }, [language]);
  const messages: Record<string, string> = {
    audio: t('The recording could not be loaded.', '无法加载实训录音。'),
    saved: t('The saved answer is unreadable. Contact an administrator.', '无法读取已保存答案，请联系管理员。'),
    answer: t('Could not read the latest edit. Your server draft is still saved.', '无法读取最新修改，服务器草稿仍保留。'),
    workspace: t('The M034 workspace could not start.', '无法启动 M034 工作台。'),
  };
  return (
    <div inert={disabled || undefined}>
      {error && <p role="alert">{messages[error]} {error === 'audio' && <button type="button" onClick={() => setLoadCount(n => n + 1)}>{t('Retry', '重试')}</button>}</p>}
      {!ready && !error && <p role="status">{t('Loading M034 workspace…', '正在加载 M034 项目实训工作台…')}</p>}
      <iframe
        ref={frame}
        title={t("M034 training workspace", "M034 项目实训工作台")}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        style={{ display: 'block', width: '100%', height: 'min(88vh, 1180px)', minHeight: 720, background: '#f7f5f5', border: '1px solid rgba(28, 31, 35, 0.1)', borderRadius: 10 }}
      />
    </div>
  );
}
