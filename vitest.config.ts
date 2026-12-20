import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["packages/*/src/**/*.test.ts", "supabase/functions/**/*.test.ts", "scripts/*.test.ts"] } },
      { test: { name: "integration", include: ["tests/{integration,security}/**/*.test.ts"], testTimeout: 20_000, hookTimeout: 40_000, maxWorkers: 3 } },
    ],
  },
});
