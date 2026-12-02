import { defineConfig } from "tsup";

// The explorer and its live check are two Node entries.
export default defineConfig({
  entry: ["src/main.ts", "src/check-main.ts"],
  format: ["esm"],
  clean: true,
  sourcemap: true,
  target: "node22",
  platform: "node",
});
