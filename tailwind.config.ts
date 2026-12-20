import type { Config } from 'tailwindcss';

// كل لون هنا مربوط بتوكن CSS، فالوضع الليلي بيتغيّر من مكان واحد.
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: 'var(--brand-navy)',
        navy2: 'var(--brand-blue)',
        navyDeep: 'var(--brand-navy-deep)',
        gold: 'var(--brand-gold)',
        gold2: 'var(--brand-champagne)',
        paper: 'var(--bg-app)',
        ink: 'var(--text)',
        muted: 'var(--text-muted)',
        ok: 'var(--success)',
        warn: 'var(--warning)',
        danger: 'var(--danger)',
        surface: 'var(--surface)',
        line: 'var(--border)',
      },
      fontFamily: {
        // عربي بـCairo أولًا: Inter أولًا كان بيخلي العربي يترسم حرف حرف على Cairo
        // فالسطر الواحد يطلع بخطين. اللاتيني والأرقام ليهم `num` تحت.
        sans: ['Cairo', 'Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        display: ['Amiri', 'Cairo', 'serif'],
        num: ['Inter', 'Cairo', 'sans-serif'],
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        DEFAULT: 'var(--radius)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        DEFAULT: 'var(--shadow)',
        lg: 'var(--shadow-lg)',
      },
    },
  },
  plugins: [],
};
export default config;
