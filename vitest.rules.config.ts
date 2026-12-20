import { defineConfig } from 'vitest/config'

// Security-rules tests. Run with `npm run test:rules`, which starts the
// Firestore and Storage emulators around them.
export default defineConfig({
  test: {
    include: ['tests/rules/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 30000,
  },
})
