import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccountEntry } from '../app/components/AccountLink';
import {
  accountDisplayName,
  accountGraphemes,
  accountInitials,
  safeClassName,
  workspaceHref,
  workspaceRoleLabel,
} from '../lib/public-account';
import type { User } from '../lib/types';

const candidateUser: User = {
  id: 'cand-001',
  name: 'Jane Candidate',
  email: 'jane@example.test',
  role: 'candidate',
  emailVerified: true,
};

const adminUser: User = {
  id: 'admin-001',
  name: 'Alex Operator',
  email: 'alex@example.test',
  role: 'admin',
  emailVerified: true,
};

test('AccountEntry loading renders 44px unclickable skeleton with aria-busy and no sign in', () => {
  const html = renderToStaticMarkup(
    AccountEntry({
      className: 'rb-public-account',
      snapshot: { status: 'loading', user: null },
      language: 'en',
    })
  );

  assert.ok(html.includes('aria-busy="true"'), 'must have aria-busy="true"');
  assert.ok(html.includes('role="status"'), 'must have role="status"');
  assert.ok(html.includes('rb-account-skeleton'), 'must have rb-account-skeleton class');
  assert.ok(!html.includes('href='), 'skeleton must not be a navigable link');
  assert.ok(!html.includes('<button'), 'skeleton must not be a clickable button');
  assert.ok(!html.includes('Sign in'), 'must not show Sign in during loading');
  assert.ok(!html.includes('登录'), 'must not show 登录 during loading');
  assert.ok(!html.includes('undefined'), 'className must never contain undefined');
});

test('AccountEntry error renders retry button instead of anonymous sign in', () => {
  let retried = false;
  const html = renderToStaticMarkup(
    AccountEntry({
      className: 'rb-public-account',
      snapshot: { status: 'error', user: null },
      onRetry: () => {
        retried = true;
      },
      language: 'en',
    })
  );

  assert.ok(html.includes('<button'), 'must render a button');
  assert.ok(html.includes('rb-account-retry'), 'must have rb-account-retry class');
  assert.ok(html.includes('Retry'), 'must have Retry text');
  assert.ok(!html.includes('href="/login"'), 'error state must not render login link');
  assert.ok(!html.includes('Sign in'), 'must not show anonymous Sign in on error');
  assert.ok(!html.includes('undefined'), 'className must never contain undefined');

  // Verify zh language label
  const htmlZh = renderToStaticMarkup(
    AccountEntry({
      snapshot: { status: 'error', user: null },
      language: 'zh',
    })
  );
  assert.ok(htmlZh.includes('重试'), 'must have 重试 text in Chinese');
  assert.ok(!htmlZh.includes('undefined'));
});

test('AccountEntry ready null confirms anonymous state and renders login link', () => {
  const htmlEn = renderToStaticMarkup(
    AccountEntry({
      className: 'rb-public-account',
      snapshot: { status: 'ready', user: null },
      language: 'en',
    })
  );

  assert.ok(htmlEn.includes('href="/login"'), 'must link to /login');
  assert.ok(htmlEn.includes('rb-account-login'), 'must have rb-account-login class');
  assert.ok(htmlEn.includes('Sign in'), 'must show Sign in for en');
  assert.ok(!htmlEn.includes('rb-account-avatar'), 'anonymous must not render avatar');
  assert.ok(!htmlEn.includes('rb-account-skeleton'), 'anonymous must not render skeleton');
  assert.ok(!htmlEn.includes('undefined'), 'className must never contain undefined');

  const htmlZh = renderToStaticMarkup(
    AccountEntry({
      snapshot: { status: 'ready', user: null },
      language: 'zh',
    })
  );
  assert.ok(htmlZh.includes('登录'), 'must show 登录 for zh');
  assert.ok(!htmlZh.includes('undefined'));
});

test('AccountEntry ready user renders 44px avatar and routes candidate to /portal', () => {
  const html = renderToStaticMarkup(
    AccountEntry({
      className: 'rb-public-account',
      snapshot: { status: 'ready', user: candidateUser },
      language: 'en',
    })
  );

  assert.ok(html.includes('href="/portal"'), 'candidate must route to /portal');
  assert.ok(html.includes('rb-account-avatar'), 'must have rb-account-avatar class');
  assert.ok(html.includes('rb-avatar-initials'), 'signed-in control shows an initials mark');
  assert.ok(html.includes('JC'), 'initials for Jane Candidate');
  assert.ok(!html.includes('rb-account-name'), 'visible name text is omitted');
  assert.ok(html.includes('title="Jane Candidate'), 'title must contain display name');
  assert.ok(html.includes('aria-label="Jane Candidate, enter Talent Portal"'), 'aria-label must include name and workspace');
  assert.ok(!html.includes('/admin'), 'candidate must not route to /admin');
  assert.ok(!html.includes('Sign in'), 'candidate must not show Sign in');
  assert.ok(!html.includes('undefined'), 'className must never contain undefined');
});

test('AccountEntry ready user routes staff to /admin with administration aria-label', () => {
  for (const role of ['admin', 'manager'] as const) {
    const staff: User = { ...adminUser, role };
    const htmlEn = renderToStaticMarkup(
      AccountEntry({
        snapshot: { status: 'ready', user: staff },
        language: 'en',
      })
    );

    assert.ok(htmlEn.includes('href="/admin"'), `${role} must route to /admin`);
    assert.ok(htmlEn.includes('rb-avatar-initials'), 'signed-in control shows initials mark');
    assert.ok(htmlEn.includes('AO'), 'initials for Alex Operator');
    assert.ok(!htmlEn.includes('rb-account-name'), 'visible name text is omitted');
    assert.ok(htmlEn.includes('enter Admin Dashboard'), 'aria-label must include Admin Dashboard');
    assert.ok(!htmlEn.includes('/portal'), 'staff must not route to /portal');
    assert.ok(!htmlEn.includes('undefined'));

    const htmlZh = renderToStaticMarkup(
      AccountEntry({
        snapshot: { status: 'ready', user: staff },
        language: 'zh',
      })
    );
    assert.ok(htmlZh.includes('进入管理后台'), 'zh aria-label must include 进入管理后台');
    assert.ok(!htmlZh.includes('undefined'));
  }
});

test('Unicode grapheme safety handles Chinese names without code unit corruption', () => {
  assert.deepEqual(accountGraphemes('张三'), ['张', '三']);
  assert.equal(accountInitials('张三'), '张三');
  assert.equal(accountInitials('司马懿'), '司马');
  assert.equal(accountInitials('李'), '李');

  const chineseUser: User = {
    id: 'cand-zh',
    name: '司马懿',
    email: 'simayi@example.test',
    role: 'candidate',
    emailVerified: true,
  };

  const html = renderToStaticMarkup(
    AccountEntry({
      snapshot: { status: 'ready', user: chineseUser },
      language: 'zh',
    })
  );

  assert.ok(html.includes('rb-avatar-initials'), 'signed-in control shows initials mark');
  assert.ok(html.includes('司马'), 'renders initials for Chinese name');
  assert.ok(!html.includes('rb-account-name'), 'visible name text is omitted');
  assert.ok(html.includes('司马懿，进入人员中心'), 'must render Chinese aria-label');
  assert.ok(html.includes('title="司马懿（人员中心）"'), 'must render Chinese title');
  assert.ok(!html.includes('undefined'));
});

test('Unicode grapheme safety handles Emoji names intact', () => {
  assert.deepEqual(accountGraphemes('👩‍💻'), ['👩‍💻']);
  assert.equal(accountInitials('👩‍💻 Ada'), '👩‍💻A');
  assert.equal(accountInitials('🌟 Nova'), '🌟N');
  assert.equal(accountInitials('Ada 🌟'), 'A🌟');

  const emojiUser: User = {
    id: 'cand-emoji',
    name: '👩‍💻 Ada',
    email: 'ada@example.test',
    role: 'candidate',
    emailVerified: true,
  };

  const html = renderToStaticMarkup(
    AccountEntry({
      snapshot: { status: 'ready', user: emojiUser },
      language: 'en',
    })
  );

  assert.ok(html.includes('rb-avatar-initials'), 'signed-in control shows initials mark');
  assert.ok(html.includes('👩‍💻A'), 'renders emoji initials');
  assert.ok(!html.includes('rb-account-name'), 'visible name text is omitted');
  assert.ok(html.includes('title="👩‍💻 Ada'), 'title must contain emoji name');
  assert.ok(!html.includes('undefined'));
});

test('Long Latin names are capped at 2 word initials, preventing layout breaking', () => {
  assert.equal(accountInitials('Alexander Montgomery III'), 'AM');
  assert.equal(accountInitials('Mary Jane Watson'), 'MJ');

  const longUser: User = {
    id: 'cand-long',
    name: 'Alexander Montgomery III',
    email: 'alexander@example.test',
    role: 'candidate',
    emailVerified: true,
  };

  const html = renderToStaticMarkup(
    AccountEntry({
      snapshot: { status: 'ready', user: longUser },
      language: 'en',
    })
  );

  assert.ok(html.includes('rb-avatar-initials'));
  assert.ok(html.includes('AM'));
  assert.ok(!html.includes('rb-account-name'));
  assert.ok(!html.includes('undefined'));
});

test('Nameless users fall back to email local-part initials and display name', () => {
  assert.equal(accountInitials('', 'candidate@example.test'), 'CA');
  assert.equal(accountInitials(null, 'ops@example.test'), 'OP');
  assert.equal(accountInitials('   ', 'z@example.test'), 'Z');
  assert.equal(accountInitials(null, null), '?');

  const namelessUser: User = {
    id: 'cand-nameless',
    name: '   ',
    email: 'developer@example.test',
    role: 'candidate',
    emailVerified: true,
  };

  const html = renderToStaticMarkup(
    AccountEntry({
      snapshot: { status: 'ready', user: namelessUser },
      language: 'en',
    })
  );

  assert.ok(html.includes('rb-avatar-initials'));
  assert.ok(html.includes('DE'));
  assert.ok(!html.includes('rb-account-name'));
  assert.ok(!html.includes('undefined'));
});

test('safeClassName filters falsey values and never produces undefined', () => {
  assert.equal(safeClassName(), '');
  assert.equal(safeClassName('foo', undefined, 'bar', null, false, 'baz'), 'foo bar baz');
  assert.equal(safeClassName(undefined, null, false), '');
  assert.ok(!safeClassName(undefined).includes('undefined'));
});

test('workspaceHref and workspaceRoleLabel produce correct role routing', () => {
  assert.equal(workspaceHref('candidate'), '/portal');
  assert.equal(workspaceHref('admin'), '/admin');
  assert.equal(workspaceHref('manager'), '/admin');
  assert.equal(workspaceHref(null), '/admin');

  assert.equal(workspaceRoleLabel('candidate', 'en'), 'Talent Portal');
  assert.equal(workspaceRoleLabel('candidate', 'zh'), '人员中心');
  assert.equal(workspaceRoleLabel('admin', 'en'), 'Admin Dashboard');
  assert.equal(workspaceRoleLabel('manager', 'zh'), '管理后台');
});
