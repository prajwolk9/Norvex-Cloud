import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { M034_CHANNEL, M034_MAX_MESSAGE_BYTES, parseM034FrameMessage } from '../lib/m034/protocol';

const nonce = 'a'.repeat(32);
test('M034 message channel rejects nonce, type and oversized payload spoofing', () => {
  const valid = { channel: M034_CHANNEL, nonce, type: 'change', payload: '{}' };
  assert.ok(parseM034FrameMessage(valid, nonce));
  for (const wrong of [null, [], { ...valid, channel: 'other' }, { ...valid, nonce: 'b'.repeat(32) }, { ...valid, type: 'submit' }, { ...valid, payload: {} }, { ...valid, payload: 'x'.repeat(M034_MAX_MESSAGE_BYTES) }]) {
    assert.equal(parseM034FrameMessage(wrong, nonce), null);
  }
  assert.equal(parseM034FrameMessage(valid, ''), null);
});

test('M034 trusted frame contains only candidate runtime and blocks remote network', () => {
  const source = readFileSync(join(process.cwd(), 'lib/m034/frame-runtime.ts'), 'utf8');
  assert.ok(source.includes("default-src 'none'"));
  assert.ok(source.includes('connect-src blob: data:'));
  assert.ok(source.includes('platformMode:true'));
  assert.equal(source.includes('src-admin'), false);
  assert.equal(source.includes('M034.Review = factory'), false);
  const component = readFileSync(join(process.cwd(), 'app/components/M034TrainingFrame.tsx'), 'utf8');
  assert.ok(component.includes('sandbox="allow-scripts"'));
  assert.equal(component.includes('allow-same-origin'), false);
  assert.ok(component.includes("event.origin !== 'null'"));
  assert.ok(component.includes('event.source !== frame.current?.contentWindow'));
});
