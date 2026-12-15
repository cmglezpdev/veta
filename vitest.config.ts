import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Agent worktrees under .claude/ hold stale copies of the suite.
    exclude: [...configDefaults.exclude, ".claude/**"],
  },
});
