import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";

// The search landing pages and guides are plain HTML files in public/. In development, Vite would answer
// their addresses with the app's homepage, so serve those files directly. The production build already does.
const STATIC_DIRS = /^\/(articles|small-business-erp-software|gst-invoicing-software|inventory-management-software|payment-tracking-software|how-to-[a-z-]+|why-your-stock-[a-z-]+)\/?$/;
function staticPages() {
  return {
    name: "bizora-static-pages",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url || "").split("?")[0];
        if (!STATIC_DIRS.test(url)) return next();
        const file = path.join(server.config.publicDir, url.replace(/\/$/, ""), "index.html");
        if (!fs.existsSync(file)) return next();
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(fs.readFileSync(file));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), staticPages()],
  server: { proxy: { "/api": "http://localhost:5001" } },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "react-vendor", test: /node_modules[\\/](react|react-dom)[\\/]/ },
            { name: "firebase-vendor", test: /node_modules[\\/](firebase|@firebase)[\\/]/ },
          ],
        },
      },
    },
  },
});
