// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import path from "node:path";
import { loadEnv } from "vite";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/supabase/vite";

// Charge toutes les variables d'environnement dans process.env pour les
// routes serveur (ex. SUPABASE_SERVICE_ROLE_KEY, sans préfixe VITE_).
const serverEnv = loadEnv(process.env.NODE_ENV ?? "development", process.cwd(), "");
Object.assign(process.env, serverEnv);

export default defineConfig({
  plugins: [mcpPlugin()],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    resolve: {
      alias: {
        // Force la copie hoisted d'entities (v6, export ./decode). La copie
        // imbriquée v7 casse le SSR. Les alias exacts "entities/decode" doivent
        // précéder l'alias racine.
        "entities/decode": path.resolve(__dirname, "node_modules/entities/dist/esm/decode.js"),
        "entities/encode": path.resolve(__dirname, "node_modules/entities/dist/esm/encode.js"),
        "entities/escape": path.resolve(__dirname, "node_modules/entities/dist/esm/escape.js"),
        "entities/lib/decode.js": path.resolve(
          __dirname,
          "node_modules/entities/dist/esm/decode.js",
        ),
        "entities/lib/encode.js": path.resolve(
          __dirname,
          "node_modules/entities/dist/esm/encode.js",
        ),
        entities: path.resolve(__dirname, "node_modules/entities"),
      },
    },
    // Cache incrémental : Vite réutilise node_modules/.vite (deps pré-bundlées,
    // métadonnées de transform) entre les builds tant que ce dossier est persisté
    // par l'environnement de build (CI / plateforme). warmup pré-transforme les
    // modules les plus lourds en amont pour lisser le temps de build.
    cacheDir: "node_modules/.vite",
    optimizeDeps: {
      // Garde les grosses deps pré-bundlées dans le cache persistant.
      include: ["react", "react-dom", "@tanstack/react-router"],
    },
    server: {
      warmup: {
        clientFiles: ["./src/routes/index.tsx", "./src/pages/Landing.tsx"],
      },
    },
  },
});
