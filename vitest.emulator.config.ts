import { defineConfig } from "vitest/config";

// Tests that need the Firestore and Storage emulators. Run with `npm run test:scripts`.
export default defineConfig({
  test: {
    include: ["scripts/**/*.emulator.test.ts", "functions/src/**/*.emulator.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
