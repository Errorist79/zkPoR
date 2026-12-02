import { defineConfig } from "tsup";

// The explorer renders each page on the server, so it builds one Node entry.
export default defineConfig({
  entry: ["src/main.ts"],
  format: ["esm"],
  clean: true,
  sourcemap: true,
  target: "node22",
  platform: "node",
});
