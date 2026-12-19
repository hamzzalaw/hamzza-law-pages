// Product-level settings: the name, tagline and copy that appears in more than
// one screen. Change the firm's identity here, not in the screens.
//
// Everything in this file is public: it ships to the browser. Never put a
// secret, a token or a real client's data in it (see docs/security-checklist.md).

export const SITE = {
  /** Short brand name. Used in the sidebar, the login screen and page metadata. */
  name: 'HAMZZA LAW',
  /** Long name for the browser tab title. */
  title: 'HAMZZA LAW — نظام إدارة مكتب المحاماة',
  /** One-line promise, shown under the logo on the login screen. */
  tagline: 'كل قضية في مكانها، وكل موعد تحت السيطرة.',
  /** Fallback firm name when the API has not sent one yet. */
  firmFallback: 'مكتب المحاماة',
  /** Public contact address for support requests (placeholder until the firm sets one). */
  supportEmail: 'support@example.com',
  /** Locale of the interface. */
  locale: 'ar',
  /** Text direction of the interface. */
  direction: 'rtl' as const,
} as const;
