// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { fileURLToPath } from "node:url";

import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// @copilotkit/runtime statically imports the MCP SDK, which pulls in pkce-challenge.
// That package only declares "browser" and "node" export conditions, so resolution
// fails outright under the cloudflare/workerd conditions Nitro builds with. Its
// browser build is the correct one for workerd anyway — it uses globalThis.crypto —
// but the exports field hides the subpath, so point at the file directly.
const pkceChallenge = fileURLToPath(
  new URL("./node_modules/pkce-challenge/dist/index.browser.js", import.meta.url),
);

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    resolve: {
      alias: {
        "pkce-challenge": pkceChallenge,
      },
    },
  },
});
