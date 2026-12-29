import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Listen on the local network too, so phones on the same Wi-Fi can join.
    host: true,
    port: 5173,
    strictPort: true,
    // The browser only talks to Vite, which forwards socket traffic to the
    // game server. Dev is then same-origin like production: no CORS, no URLs
    // to configure.
    proxy: {
      "/socket.io": { target: "http://localhost:3001", ws: true },
    },
  },
});
