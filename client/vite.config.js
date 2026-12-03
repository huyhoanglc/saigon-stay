import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import seoPages from "./seo/vitePlugin.js";

// https://vite.dev/config/
export default defineConfig({
  // seoPages: sau khi build thì tạo HTML dựng sẵn, 404.html, sitemap.xml (xem seo/vitePlugin.js)
  plugins: [react(), tailwindcss(), seoPages()],
  server: {
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
});
