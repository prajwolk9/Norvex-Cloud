import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accountDisplayName,
  accountGraphemes,
  accountInitials,
  sessionWorkspaceBlock,
  workspaceHref,
  workspaceLabel,
} from '../lib/account-presentation';

test('accountGraphemes keeps emoji and CJK as whole units', () => {
  assert.deepEqual(accountGraphemes('张三'), ['张', '三']);
  assert.deepEqual(accountGraphemes('👩‍💻'), ['👩‍💻']);
  assert.ok((accountGraphemes('👩‍💻')[0]?.length ?? 0) > 2);
  assert.deepEqual(accountGraphemes('A'), ['A']);
});

test('accountInitials uses graphemes for Chinese names', () => {
  assert.equal(accountInitials('张三'), '张三');
  assert.equal(accountInitials('司马懿'), '司马');
  assert.equal(accountInitials('李'), '李');
});

test('accountInitials keeps emoji intact instead of splitting code units', () => {
  assert.equal(accountInitials('🌟'), '🌟');
  assert.equal(accountInitials('👩‍💻 Ada'), '👩‍💻A');
  assert.equal(accountInitials('Ada 🌟'), 'A🌟');
});

test('accountInitials falls back to the email local-part when the name is empty', () => {
  assert.equal(accountInitials('', 'invented.person@example.test'), 'IN');
  assert.equal(accountInitials('   ', 'a@example.test'), 'A');
  assert.equal(accountInitials(null, 'zh@example.test'), 'ZH');
  assert.equal(accountInitials(undefined, undefined), '?');
  assert.equal(accountInitials('', ''), '?');
});

test('accountInitials caps long Latin names at one or two word initials', () => {
  assert.equal(accountInitials('Alexandria'), 'A');
  assert.equal(
    accountInitials('Mary Jane Watson Extra Names'),
    'MJ',
  );
  assert.equal(accountInitials('john smith'), 'JS');
  assert.equal(accountInitials('张三 · Alex Chen'), '张A');
  assert.equal(accountInitials('Ada — Lovelace'), 'AL');
  assert.equal(accountInitials('...', 'invented.person@example.test'), 'IN');
});

test('accountDisplayName prefers a trimmed name and falls back to email', () => {
  assert.equal(accountDisplayName('  Ada Lovelace  ', 'ada@example.test'), 'Ada Lovelace');
  assert.equal(accountDisplayName('', 'ada@example.test'), 'ada@example.test');
  assert.equal(accountDisplayName('   ', 'ada@example.test'), 'ada@example.test');
  assert.equal(accountDisplayName('', ''), '');
});

test('workspaceHref and workspaceLabel route candidates to portal and others to admin', () => {
  assert.equal(workspaceHref('candidate'), '/portal');
  assert.equal(workspaceHref('manager'), '/admin');
  assert.equal(workspaceHref('admin'), '/admin');
  assert.equal(workspaceHref(null), '/admin');
  assert.equal(workspaceLabel('candidate', 'en'), 'My workspace');
  assert.equal(workspaceLabel('candidate', 'zh'), '人员中心');
  assert.equal(workspaceLabel('admin', 'en'), 'Administration');
  assert.equal(workspaceLabel('manager', 'zh'), '管理后台');
});

test('sessionWorkspaceBlock only confirms ended or switched sessions when ready', () => {
  assert.equal(sessionWorkspaceBlock('u1', 'loading', null), 'none');
  assert.equal(sessionWorkspaceBlock('u1', 'error', null), 'none');
  assert.equal(sessionWorkspaceBlock('u1', 'loading', { id: 'u2' }), 'none');
  assert.equal(sessionWorkspaceBlock(undefined, 'ready', null), 'none');
  assert.equal(sessionWorkspaceBlock('u1', 'ready', null), 'ended');
  assert.equal(sessionWorkspaceBlock('u1', 'ready', { id: 'u2' }), 'switched');
  assert.equal(sessionWorkspaceBlock('u1', 'ready', { id: 'u1' }), 'none');
});
