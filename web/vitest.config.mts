import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true }, // "@/..." as in the app
  test: { exclude: [...configDefaults.exclude, "e2e/**"] },
});
