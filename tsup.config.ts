import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["server/index.ts"],
  format: ["esm"],
  outDir: "dist-server",
  clean: true,
  target: "node22",
});
