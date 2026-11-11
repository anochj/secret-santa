import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const apiUrl = process.env.API_URL ?? "http://localhost:3000";

export default defineConfig({
  plugins: [react()],
  server: {
    // Forward API paths to the Hono server so the dashboard calls same-origin.
    proxy: {
      "/health": apiUrl,
      "/api": apiUrl,
    },
  },
});
