/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { mockApi } from './mock/mock-api.ts';
import { cartScript, cartScriptPath, scriptVersion } from './src/lunch/cart-script.ts';

/** Tálválogató's cart script for the phone, a file of its own beside the app. */
const cartScriptFile = (): Plugin => {
  const source = cartScript(scriptVersion(new Date()));
  return {
    name: 'cart-script',
    configureServer(server) {
      server.middlewares.use(cartScriptPath, (_request, response) => {
        response.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        response.end(source);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: cartScriptPath.slice(1), source });
    },
  };
};

// `npm run dev`: the app with hot reload against the running local platform (/graphql,
// /config.json and the file route taken from https://admin.localhost, so login and data work as
// in the real build).
// `npm run mock`: the same app against the mock API (mock/mock-api.ts): no platform needed; the
// browser tests use it.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'mock' ? [react(), cartScriptFile(), mockApi()] : [react(), cartScriptFile()],
  server:
    mode === 'mock'
      ? { host: true, port: 5180, strictPort: true }
      : {
          proxy: Object.fromEntries(
            ['/graphql', '/config.json', '/files', '/ids'].map((path) => [path, { target: 'https://admin.localhost', changeOrigin: true, secure: false }]),
          ),
        },
  // Loaded only when a map is shown: found then, Vite's server would reload the page in the middle of its use.
  optimizeDeps: { include: ['maplibre-gl'] },
  test: { include: ['src/**/*.test.{ts,tsx}'], server: { deps: { inline: [/@graphql-tools/] } } },
}));
