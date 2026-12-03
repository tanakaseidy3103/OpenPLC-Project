import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Backend alvo do proxy. Padrão: porta 8000. Sobrescreva com AIPLC_BACKEND=http://127.0.0.1:8100.
declare const process: { env: Record<string, string | undefined> };
const backend = process.env.AIPLC_BACKEND ?? "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": backend,
      "/ws": { target: backend, ws: true },
    },
  },
});
