import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteLink } from '../lib/portal-link.ts';

// التوكن في الـfragment مش في الـquery: الـfragment مش بيتبعت للسيرفر ولا في
// Referer، فمفتاح الدعوة ما بيتسرّبش لأي مورد بيتحمّل من الصفحة.
test('توكن الدعوة في الـfragment مش الـquery', () => {
  const link = inviteLink('abc123', 'https://example.test', '/app');
  assert.equal(link, 'https://example.test/app/portal/#t=abc123');
  assert.ok(!link.includes('?'));
  assert.ok(link.includes('#t='));
});

test('التوكن بيتشفّر في الرابط', () => {
  const link = inviteLink('a b/c&d', 'https://example.test', '');
  assert.ok(link.endsWith(`#t=${encodeURIComponent('a b/c&d')}`));
  assert.ok(!link.includes('a b/c&d'));
});
