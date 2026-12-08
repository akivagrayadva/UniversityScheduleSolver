import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  // The site is served from a subpath: https://akivagrayadva.github.io/UniversityScheduleSolver/
  // (GitHub Pages, .github/workflows/deploy.yml). On a custom domain of its
  // own (e.g. a subdomain pointed at GitHub Pages), change this to '/'.
  base: '/UniversityScheduleSolver/',
  plugins: [react()],
  test: {
    // Match every test file under src/, including .tsx component tests and
    // .spec files, so a test can never be skipped because of its name.
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    // Tests that solve a real term take seconds by design (the solver's budgets
    // are measured in seconds on the benchmark laptop), and longer on battery
    // under coverage with other test files running alongside; the 5 s default
    // failed a different one each run. A hung solver still fails, in 30 s.
    testTimeout: 30_000,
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
