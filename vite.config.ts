/// <reference types="vitest/config" />
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { mockApi } from './mock/mock-api.ts';
import { cartScript, cartScriptPath, scriptVersion } from './src/lunch/cart-script.ts';
import { takeAlongScript } from './vite.take-along.ts';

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

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

/** Wornways' web app, built already in its package: its files below /wornways-app/, for the frame of src/wornways/. */
const wornwaysApp = (): Plugin => {
  const folder = join(fileURLToPath(import.meta.resolve('@tkotosz/wornways-embed/package.json')), '..', 'app');
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => join(file.parentPath, file.name).slice(folder.length + 1));
  return {
    name: 'wornways-app',
    configureServer(server) {
      server.middlewares.use('/wornways-app/', (request, response, next) => {
        const name = new URL(request.url ?? '/', 'http://localhost').pathname.slice(1);
        if (!files.includes(name)) return next();
        response.setHeader('Content-Type', TYPES[extname(name)] ?? 'application/octet-stream');
        response.end(readFileSync(join(folder, name)));
      });
    },
    generateBundle() {
      for (const name of files) this.emitFile({ type: 'asset', fileName: `wornways-app/${name}`, source: readFileSync(join(folder, name)) });
    },
  };
};

// `npm run dev`: the app with hot reload against the running local platform (/graphql,
// /config.json, the file route and the small pictures taken from https://admin.localhost, so login and data work as
// in the real build).
// `npm run mock`: the same app against the mock API (mock/mock-api.ts): no platform needed; the
// browser tests use it.
export default defineConfig(({ mode }) => ({
  plugins: [react(), cartScriptFile(), wornwaysApp(), takeAlongScript(), ...(mode === 'mock' ? [mockApi()] : [])],
  server:
    mode === 'mock'
      ? { host: true, port: 5180, strictPort: true }
      : {
          proxy: Object.fromEntries(
            ['/graphql', '/config.json', '/files', '/ids', '/thumbnails'].map((path) => [path, { target: 'https://admin.localhost', changeOrigin: true, secure: false }]),
          ),
        },
  // Loaded only when a map or the video editor is shown: found then, Vite's server would reload the page in the middle of its use.
  optimizeDeps: { include: ['maplibre-gl', '@tkotosz/wornways-embed'] },
  test: { include: ['src/**/*.test.{ts,tsx}', 'packages/*/src/**/*.test.{ts,tsx}'], server: { deps: { inline: [/@graphql-tools/] } } },
}));
