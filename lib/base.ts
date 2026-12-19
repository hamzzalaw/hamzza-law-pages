// The site is served from a GitHub Pages project path, so every asset URL is
// built from this prefix instead of a root-absolute path.
//
// `withBase` is pure and exported on its own so it can be tested without
// reloading the module; `asset` is the one every screen uses.

/** Prefix a root-absolute path with the deployment base path. */
export function withBase(base: string, path: string): string {
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}${suffix}`;
}

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export function asset(path: string): string {
  return withBase(BASE_PATH, path);
}
