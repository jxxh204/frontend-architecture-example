import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    setupFiles: "./tests/setup.ts",
    // coupon-shop-example은 따로 설치하고 테스트하는 프로젝트라 여기서는 빼요.
    include: ["{src,tests}/**/*.test.{ts,tsx}"],
  },
});
