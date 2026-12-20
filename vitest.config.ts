import { defineConfig } from 'vitest/config'

// Unit tests. Tests that need the Firebase emulators have their own configs
// and npm scripts (see vitest.rules.config.ts).
export default defineConfig({
  test: {
    exclude: ['**/node_modules/**', '**/dist/**', 'functions/**', 'tests/rules/**', '**/*.emulator.test.ts'],
    passWithNoTests: true,
  },
})
