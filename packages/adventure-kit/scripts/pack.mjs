// Makes the package other apps install: dist/tkotosz-adventure-kit-<version>.tgz with JavaScript, its types and the styles.
// Here the app takes the package from src/ as it is, so `exports` in package.json points there; in the packed one it points at
// what is built.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const built = join(root, 'dist/package');
const run = (command, args) => execFileSync(command, args, { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] });

rmSync(join(root, 'dist'), { recursive: true, force: true });
mkdirSync(built, { recursive: true });
run('npx', ['tsc', '-p', 'tsconfig.build.json']);
// TypeScript gives the files' new names to the JavaScript only
for (const file of readdirSync(built, { recursive: true }).filter((name) => name.endsWith('.d.ts'))) {
  const path = join(built, file);
  writeFileSync(path, readFileSync(path, 'utf8').replace(/(from |import\()(['"])(\.[^'"]+)\.tsx?\2/g, '$1$2$3.js$2'));
}
cpSync(join(root, 'src'), built, { recursive: true, filter: (path) => !/\.tsx?$/.test(path) });
cpSync(join(root, 'README.md'), join(built, 'README.md'));

const { exports: sources, ...about } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const exported = Object.entries(sources).map(([name, file]) => {
  const path = file.replace('./src/', './');
  return [name, path.endsWith('.css') ? path : { types: path.replace(/\.ts$/, '.d.ts'), default: path.replace(/\.ts$/, '.js') }];
});
writeFileSync(join(built, 'package.json'), `${JSON.stringify({ ...about, exports: Object.fromEntries(exported) }, null, 2)}\n`);
run('npm', ['pack', './dist/package', '--pack-destination', 'dist', '--silent']);
