// Server enums must never reach the reader as raw English.
//
// A label map can fall behind the API: a new enum value ships, the map misses
// it, and the screen prints `EXPERT_DEPOSIT` at an Arabic-only lawyer. The
// visible text stays clean Arabic; the raw key goes into the element's title
// and one console warning per key, so the gap is still discoverable and a new
// server enum gets reported instead of shipped.
const warned = new Set<string>();

export function orUnknown(
  key: string | null | undefined,
  // Pass a map only when its keys are grounded in the API. An empty map is
  // honest: it says «we have no label for this» instead of inventing one.
  map: Record<string, string> = {},
  fallback = 'غير معروف',
): string | null {
  if (!key) return null;
  const hit = map[key];
  if (hit) return hit;
  if (!warned.has(key)) {
    warned.add(key);
    console.warn('[labels] مفتاح غير مترجم من الخادم:', key);
  }
  return fallback;
}

// The raw key for a tooltip, or undefined when the map already covers it.
export function rawHint(key: string | null | undefined, map: Record<string, string> = {}): string | undefined {
  return key && !map[key] ? key : undefined;
}
