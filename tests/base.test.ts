// The site is served from a project path on GitHub Pages, so every asset URL is
// built from NEXT_PUBLIC_BASE_PATH. A regression here breaks fonts and icons in
// production while local development still looks fine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBase } from '../lib/base.ts';

test('withBase prefixes the base path exactly once', () => {
  assert.equal(withBase('/hamzza-law-pages', '/mark.png'), '/hamzza-law-pages/mark.png');
  assert.equal(withBase('/hamzza-law-pages', 'mark.png'), '/hamzza-law-pages/mark.png');
});

test('withBase leaves the path alone when no base path is configured', () => {
  assert.equal(withBase('', '/mark.png'), '/mark.png');
  assert.equal(withBase('', 'fonts/cairo.woff2'), '/fonts/cairo.woff2');
});
