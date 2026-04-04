import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: "./",
  root: path.join(__dirname, "renderer"),
  build: {
    outDir: path.join(__dirname, "renderer-dist"),
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: (id) => (id.includes("recharts") ? "recharts" : undefined),
      },
    },
    chunkSizeWarningLimit: 600,
  },
  plugins: [react()],
});
