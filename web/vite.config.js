import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the API runs beside Vite (`npm start` in the repository root); on the
// deployment Caddy serves both from one origin, so no CORS is needed in either case.
const API = "http://127.0.0.1:3000";
const API_PATHS = [
  "/auth",
  "/me",
  "/users",
  "/classes",
  "/labs",
  "/submissions",
  "/review-items",
  "/appeals",
];

export default defineConfig({
  base: "/app/",
  plugins: [react(), tailwindcss()],
  server: { proxy: Object.fromEntries(API_PATHS.map((path) => [path, API])) },
  preview: { proxy: Object.fromEntries(API_PATHS.map((path) => [path, API])) },
  // Monaco is one large chunk, loaded only by the pages that show code.
  build: { chunkSizeWarningLimit: 4000 },
});
