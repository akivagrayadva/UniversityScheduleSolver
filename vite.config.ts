import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    // Match every test file under src/, including .tsx component tests and
    // .spec files, so a test can never be skipped because of its name.
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      // Report every source file, not just the ones a test happened to load,
      // so a file with no tests shows up as 0% instead of disappearing.
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.{test,spec}.{ts,tsx}',
        'src/testing/**', // shared test helpers
        'src/main.tsx', // React bootstrap, no logic
      ],
      // Below any of these, `npm run test:coverage` fails.
      thresholds: {
        statements: 80,
        branches: 80,
        functions: 80,
        lines: 80,
      },
    },
  },
})
