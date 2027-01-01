import { fileURLToPath } from 'node:url';
import { build, type Plugin } from 'vite';

const PATH = '/take-along.js';

/** One script with everything in it, styles too, so that a page with it needs nothing else. */
async function script(): Promise<string> {
  const made = await build({
    configFile: false,
    root: fileURLToPath(new URL('.', import.meta.url)),
    logLevel: 'error',
    publicDir: false,
    // the same script in the development server, whose own mode is another one
    define: { 'process.env.NODE_ENV': '"production"' },
    oxc: { jsx: { runtime: 'automatic', development: false } },
    build: { write: false, rolldownOptions: { input: 'src/plans/road/file/main.tsx', output: { format: 'iife' } } },
  });
  const [{ output }] = [made].flat() as { output: { type: string; code?: string }[] }[];
  return output.find((part) => part.type === 'chunk')!.code!;
}

/** The script of the file to take along (`src/plans/road/file/`), a file of its own beside the app: the app puts it into the file. */
export const takeAlongScript = (): Plugin => ({
  name: 'take-along-script',
  configureServer(server) {
    server.middlewares.use(PATH, (_request, response, next) => {
      script().then((source) => {
        response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        response.end(source);
      }, next);
    });
  },
  async generateBundle() {
    this.emitFile({ type: 'asset', fileName: PATH.slice(1), source: await script() });
  },
});
