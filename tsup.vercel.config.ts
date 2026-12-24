import { defineConfig } from "tsup";

/** Gera a função serverless da Vercel como um único arquivo ESM em api/index.js. */
export default defineConfig({
  entry: { index: "server/vercel.ts" },
  format: ["esm"],
  outDir: "api",
  clean: false,
  target: "node22",
  platform: "node",
  splitting: false,
  sourcemap: false,
});
