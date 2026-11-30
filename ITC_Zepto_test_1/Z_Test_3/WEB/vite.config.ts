import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import { terminalRunnerPlugin } from "./terminalRunner";

export default defineConfig({
  plugins: [react(), terminalRunnerPlugin()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/\/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) {
            return "animation-vendor";
          }
        },
      },
    },
  },
});
