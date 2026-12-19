// Flat ESLint config. `next/core-web-vitals` is the Next.js rule set that keeps
// the static export healthy; `next/typescript` adds the TypeScript rules.
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  {
    ignores: ['.next/**', 'out/**', 'node_modules/**', 'next-env.d.ts', 'public/**', 'tsconfig.tsbuildinfo'],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    rules: {
      // The API payloads are untyped JSON from the Worker; the screens narrow
      // them at the point of use, so `any` in the transport layer is deliberate.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'react-hooks/exhaustive-deps': 'warn',
      // The build is a static export and every image is a local PNG that is
      // already sized for its slot, so next/image adds a runtime it cannot use.
      '@next/next/no-img-element': 'off',
    },
  },
];

export default config;
