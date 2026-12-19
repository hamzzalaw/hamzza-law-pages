// Formatting helpers. These are pure functions over the API's payloads, so they
// are the cheapest place to catch a regression in dates or money display.
//
// The interface is Arabic (ar-EG), so numbers and times come out in Arabic-Indic
// digits ("١١:٣٠ ص"). The assertions below check behaviour, not a specific glyph:
// a switch to Latin digits must not fail the suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { d, dt, money, monthKey, t, todayKey } from '../lib/format.ts';

const ARABIC_DIGIT = /[\u0660-\u0669]|\d/;

test('dates fall back to a dash instead of "Invalid Date"', () => {
  assert.equal(d(null), '—');
  assert.equal(d(undefined), '—');
  assert.equal(dt(''), '—');
  assert.equal(t(null), '');
});

test('a known instant renders a full date and a Cairo time', () => {
  // 2026-03-01T09:30:00Z is 11:30 in Cairo (UTC+2 in March).
  const date = d('2026-03-01T09:30:00Z');
  const time = t('2026-03-01T09:30:00Z');
  assert.match(date, ARABIC_DIGIT);
  assert.ok(date.includes('٢٠٢٦') || date.includes('2026'), `unexpected year in ${date}`);
  assert.ok(/١١|11/.test(time), `expected 11 o'clock in ${time}`);
  assert.ok(/٣٠|30/.test(time), `expected :30 in ${time}`);
});

test('money keeps a numeric value and never renders NaN', () => {
  assert.ok(money(1500).includes('٥٠٠') || money(1500).includes('500'));
  assert.match(money('250.5'), ARABIC_DIGIT);
  assert.doesNotMatch(money('not-a-number'), /NaN/);
  assert.equal(money(null), money(0));
});

test('day and month keys are ISO-shaped in Cairo time', () => {
  assert.match(todayKey(), /^\d{4}-\d{2}-\d{2}$/);
  assert.match(monthKey(new Date('2026-12-31T22:00:00Z')), /^\d{4}-\d{2}$/);
});
