import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// React calls /api/generate on its own origin; Vite forwards it to the
// Node/Express backend. Change VITE_PROXY_TARGET in .env if the backend runs
// on another port or on a teammate's computer (use their LAN IP, not localhost).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.VITE_PROXY_TARGET || "http://localhost:3000";
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: { "/api": { target, changeOrigin: true } }
    },
    preview: {
      port: 4173,
      proxy: { "/api": { target, changeOrigin: true } }
    }
  };
});
