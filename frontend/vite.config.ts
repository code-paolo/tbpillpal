import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { copyFileSync } from "fs";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const isProd = mode === "production";
  const base = isProd ? "/" : ""; // Use root path in production

  return {
    plugins: [
      react(),
      {
        name: "copy-redirects",
        closeBundle() {
          // Copy _redirects file to dist folder after build
          try {
            copyFileSync(
              path.resolve(__dirname, "public/_redirects"),
              path.resolve(__dirname, "dist/_redirects")
            );
            console.log("✅ _redirects file copied to dist folder");
          } catch (err) {
            console.error("❌ Error copying _redirects file:", err);
          }
        },
      },
    ],
    base: base,
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      host: "127.0.0.1", // Use 127.0.0.1 instead of localhost for Firebase authentication
      port: 5173,
      proxy: {
        "/api": {
          target: isProd
            ? "https://pilly-v2-wywj.vercel.app/"
            : "http://127.0.0.1:5001", // Updated to use 127.0.0.1 instead of localhost
          changeOrigin: true,
          secure: false,
        },
      },
    },
    define: {
      "import.meta.env.VITE_APP_BASE_URL": JSON.stringify(base),
    },
  };
});
