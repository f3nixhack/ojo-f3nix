import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const srcDir = path.join(root, 'dist');
const dstDir = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'www');

if (!fs.existsSync(srcDir)) {
  console.error('Error: dist/ no existe. Ejecutá `npm run build:web` primero.');
  process.exit(1);
}

fs.rmSync(dstDir, { recursive: true, force: true });
fs.mkdirSync(dstDir, { recursive: true });
fs.cpSync(srcDir, dstDir, { recursive: true });

// Eliminar archivos innecesarios para Android WebView si existen
for (const skip of ['privacidad.html', 'app-ads.txt']) {
  const p = path.join(dstDir, skip);
  if (fs.existsSync(p)) fs.rmSync(p, { force: true });
}

console.log(`Synced dist/ -> ${dstDir}`);
