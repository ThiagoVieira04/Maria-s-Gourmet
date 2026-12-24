import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["server/index.ts"],
  format: ["esm"],
  outDir: "dist-server",
  clean: true,
  target: "node22",
  // Importante: mantém o prefixo `node:` (ex.: `node:sqlite`). Sem isso o bundle tenta importar o pacote "sqlite" do npm.
  removeNodeProtocol: false,
});
