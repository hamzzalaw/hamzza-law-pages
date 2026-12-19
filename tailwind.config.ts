import type { Config } from 'tailwindcss';
import { COLORS } from './lib/theme';

// Colours live in lib/theme.ts. Add a Tailwind alias here only when a class name
// is needed for an existing token, so the palette stays single-sourced.
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: COLORS.navy,
        navy2: COLORS.navy2,
        gold: COLORS.gold,
        gold2: COLORS.gold2,
        paper: COLORS.paper,
        ink: COLORS.ink,
        ok: COLORS.ok,
        warn: COLORS.warn,
        danger: COLORS.danger,
      },
      fontFamily: {
        sans: ['Cairo', 'Tajawal', 'Segoe UI', 'system-ui', 'sans-serif'],
        display: ['Amiri', 'serif'],
      },
    },
  },
  plugins: [],
};
export default config;
