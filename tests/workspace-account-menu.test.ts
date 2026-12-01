import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import WorkspaceAccountMenu from '../app/components/WorkspaceAccountMenu';
import type { User } from '../lib/types';

const admin: User = {
  id: 'admin-001',
  name: 'Site Administrator',
  email: 'admin@example.test',
  role: 'admin',
  emailVerified: true,
};

function markup(open: boolean, language: 'zh' | 'en' = 'zh') {
  return renderToStaticMarkup(createElement(WorkspaceAccountMenu, {
    user: admin,
    language,
    open,
    onToggle: () => {},
    onClose: () => {},
    onSignOut: () => {},
  }));
}

test('closed workspace account is only the avatar button', () => {
  const html = markup(false);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /aria-haspopup="menu"/);
  assert.match(html, /nc-workspace-account__avatar/);
  assert.match(html, />SA</);
  assert.match(html, /title="Site Administrator"/);
  assert.doesNotMatch(html, /role="menu"/);
  assert.doesNotMatch(html, /退出登录/);
  assert.doesNotMatch(html, /nc-workspace-account__name/);
});

test('open workspace account menu shows the name, workspace, and sign out', () => {
  const html = markup(true);
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, /role="menu"/);
  assert.match(html, /Site Administrator/);
  assert.match(html, /admin@example.test/);
  assert.match(html, /href="\/admin"/);
  assert.match(html, /进入管理后台/);
  assert.match(html, /退出登录/);
  assert.match(html, /nc-workspace-account__sign-out/);
});

test('english workspace menu uses the staff destination', () => {
  const html = markup(true, 'en');
  assert.match(html, /Open Administration/);
  assert.match(html, /Sign out/);
  assert.match(html, /Account menu/);
});
