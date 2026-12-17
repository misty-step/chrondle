import { defineConfig } from "vitest/config";
import { baseVitestConfig } from "./vitest.config";

// An inherited root include also runs every browser test inside convex-edge.
// Scope the browser pattern to jsdom and keep the Convex project intact.
export default defineConfig({
  ...baseVitestConfig,
  test: {
    ...baseVitestConfig.test,
    projects: baseVitestConfig.test.projects.map((project) =>
      project.test.name === "default"
        ? { ...project, test: { ...project.test, include: ["**/*.integration.test.{ts,tsx}"] } }
        : project,
    ),
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
