import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Same "@/..." paths as tsconfig, so tests can load modules that import through it.
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    include: ["lib/**/*.test.ts"],
    environment: "node", // Node 18+ exposes Web Crypto globally, enough for mnemonicToSeed
  },
});
