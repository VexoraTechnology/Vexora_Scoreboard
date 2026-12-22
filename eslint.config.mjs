// Flat ESLint config: Next.js core-web-vitals + TypeScript rules, ignoring generated output.
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'out/**', 'coverage/**', 'next-env.d.ts', 'src/generated/**', 'src/components/bits/**', 'uploads/**']),
]);
