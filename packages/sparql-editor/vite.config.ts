/// <reference types="vitest/config" />
import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: ["src/index.ts"],
    dts: { generator: "tsgo" },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
