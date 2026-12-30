import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The page guests of a shared trip get (trip.html): a build of its own, so that nothing of the admin app is on the public
// address. Its files are below /trip-page/ there (nginx/default.conf.template, the second server).
export default defineConfig({
  plugins: [react()],
  base: '/trip-page/',
  publicDir: false,
  build: { outDir: 'dist-guest/trip-page', emptyOutDir: true, rolldownOptions: { input: 'trip.html' } },
});
