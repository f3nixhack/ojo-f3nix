import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

fs.mkdirSync(path.join(root, 'dist-server'), { recursive: true });
fs.mkdirSync(path.join(root, 'dist-electron'), { recursive: true });

// 1. Servidor de producción independiente (`npm run start` / `INICIAR-OJO-F3NIX.bat`)
await build({
  entryPoints: [path.join(root, 'server', 'prodServer.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  outfile: path.join(root, 'dist-server', 'prodServer.mjs'),
  external: ['vite'],
});

// 2. Proceso principal de Electron (`dist-electron/main.cjs`)
await build({
  entryPoints: [path.join(root, 'electron', 'main.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: path.join(root, 'dist-electron', 'main.cjs'),
  external: ['electron', 'vite'],
});

// 3. Preload seguro de Electron (`dist-electron/preload.cjs`)
await build({
  entryPoints: [path.join(root, 'electron', 'preload.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: path.join(root, 'dist-electron', 'preload.cjs'),
  external: ['electron'],
});

console.log('Built dist-server/prodServer.mjs, dist-electron/main.cjs and dist-electron/preload.cjs');
