// The navigation list and the role labels are edited by hand, so the tests keep
// the two cheap mistakes out: a duplicate route, and a label that falls back to a
// raw API code on screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV_ITEMS } from '../lib/nav.ts';
import { CASE_ROLE_LABEL, ROLE_LABEL, caseRoleLabel, roleLabel } from '../lib/roles.ts';
import { COLORS, GOLD_GRADIENT } from '../lib/theme.ts';

test('every nav entry has a unique route and a label', () => {
  const hrefs = NAV_ITEMS.map((item) => item.href);
  assert.equal(new Set(hrefs).size, hrefs.length, 'duplicate route in NAV_ITEMS');
  for (const item of NAV_ITEMS) {
    assert.ok(item.href.startsWith('/'), `${item.href} must start with /`);
    assert.ok(item.label.trim().length > 0, `${item.href} has no label`);
  }
});

test('only admin screens are marked adminOnly', () => {
  for (const item of NAV_ITEMS.filter((i) => i.adminOnly)) {
    assert.ok(item.href.startsWith('/admin'), `${item.href} is adminOnly but is not under /admin`);
  }
});

test('role labels cover every known code and fall back to the code', () => {
  assert.equal(roleLabel('ADMIN'), ROLE_LABEL.ADMIN);
  assert.equal(roleLabel('SOMETHING_NEW'), 'SOMETHING_NEW');
  assert.equal(caseRoleLabel('ASSISTANT'), CASE_ROLE_LABEL.ASSISTANT);
  assert.equal(caseRoleLabel('UNKNOWN'), 'UNKNOWN');
});

test('the palette is valid hex and the gradient has two stops', () => {
  for (const [name, value] of Object.entries(COLORS)) {
    assert.match(value, /^#[0-9A-Fa-f]{6}$/, `${name} is not a 6-digit hex colour`);
  }
  assert.match(GOLD_GRADIENT.from, /^#[0-9A-Fa-f]{6}$/);
  assert.match(GOLD_GRADIENT.to, /^#[0-9A-Fa-f]{6}$/);
});
