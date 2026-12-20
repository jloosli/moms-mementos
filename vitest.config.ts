import { configDefaults, defineConfig } from "vitest/config";

// Unit tests only. Emulator-backed tests (*.emulator.test.ts, tests/rules/)
// run under `firebase emulators:exec` via their own npm scripts.
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, "**/*.emulator.test.ts", "tests/rules/**"],
  },
});
