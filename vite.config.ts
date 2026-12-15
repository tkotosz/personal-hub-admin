/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { mockApi } from './mock/mock-api.ts';

// `npm run dev`: the app with hot reload against the running local platform (/graphql,
// /config.json and the file route taken from https://admin.localhost, so login and data work as
// in the real build).
// `npm run mock`: the same app against the mock API (mock/mock-api.ts): no platform needed; the
// browser tests use it.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'mock' ? [react(), mockApi()] : [react()],
  server:
    mode === 'mock'
      ? { host: true, port: 5180, strictPort: true }
      : {
          proxy: Object.fromEntries(
            ['/graphql', '/config.json', '/files', '/ids'].map((path) => [path, { target: 'https://admin.localhost', changeOrigin: true, secure: false }]),
          ),
        },
  test: { include: ['src/**/*.test.{ts,tsx}'], server: { deps: { inline: [/@graphql-tools/] } } },
}));
