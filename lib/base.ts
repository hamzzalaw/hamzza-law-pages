// The site is served from a GitHub Pages project path, so every asset URL is
// built from this prefix instead of a root-absolute path.
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export function asset(path: string): string {
  return `${BASE_PATH}${path.startsWith('/') ? path : `/${path}`}`;
}
