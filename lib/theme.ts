// Single source of truth for the brand palette.
//
// Everything visual reads from here: `tailwind.config.ts` builds the Tailwind
// colour scale from it, the PDF/canvas drawing code uses the raw values, and
// `app/globals.css` mirrors them as CSS variables for the dark theme.
// Change a colour once here and the whole product follows.
//
// The CSS variables in app/globals.css are the runtime copy (they switch with
// the light/dark theme). Keep the two in sync when you change a value here:
// the tokens below are the light theme.

export const COLORS = {
  /** Deep navy: sidebar, login background, primary buttons, PDF signature ink. */
  navy: '#0B1F3A',
  /** Slightly lifted navy used for cards on dark backgrounds. */
  navy2: '#14283F',
  /** Brand gold: accents, kickers, focus rings. */
  gold: '#C8A24A',
  /** Light gold used for text on dark backgrounds. */
  gold2: '#E2C583',
  /** Page background (warm paper). */
  paper: '#F7F4EC',
  /** Body text. */
  ink: '#12233B',
  /** Success. */
  ok: '#21865B',
  /** Warning. */
  warn: '#E5A52B',
  /** Danger / destructive. */
  danger: '#C74747',
} as const;

/** The two stops of the gold gradient used on primary calls to action. */
export const GOLD_GRADIENT = { from: '#D7B368', to: '#B98F3C' } as const;

/** CSS `background` value for the gold gradient, for inline styles. */
export const GOLD_GRADIENT_CSS = `linear-gradient(90deg,${GOLD_GRADIENT.from},${GOLD_GRADIENT.to})`;
