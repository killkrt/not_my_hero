import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    // Three.js alone is larger than Vite's default warning size.
    chunkSizeWarningLimit: 800,
  },
  test: {
    // The Simulation is tested without a browser.
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // The longest tests take a few seconds. The rest is margin for a busy machine.
    testTimeout: 60_000,
  },
});
