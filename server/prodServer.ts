import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { handleApiRequest } from './devProxy';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function serveStaticFile(distDir: string, reqPath: string, res: http.ServerResponse) {
  let cleanPath = decodeURIComponent(reqPath.split('?')[0]);
  if (cleanPath === '/' || cleanPath === '') cleanPath = '/index.html';

  const resolvedDist = path.resolve(distDir);
  let targetPath = path.resolve(resolvedDist, `.${cleanPath}`);

  // Prevenir path traversal fuera de distDir
  if (!targetPath.startsWith(resolvedDist)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
    const ext = path.extname(cleanPath);
    if (ext && ext !== '.html') {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }
    targetPath = path.join(resolvedDist, 'index.html');
  }

  const ext = path.extname(targetPath).toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
  if (cleanPath.startsWith('/assets/') || cleanPath.startsWith('/cesium/')) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
  } else {
    res.setHeader('Cache-Control', 'no-cache');
  }
  fs.createReadStream(targetPath).pipe(res);
}

export interface RunningServer {
  server: http.Server;
  port: number;
  url: string;
  close: () => Promise<void>;
}

export function startProductionServer(options: {
  distDir: string;
  host?: string;
  port?: number;
}): Promise<RunningServer> {
  const host = options.host ?? '127.0.0.1';
  const requestedPort = options.port ?? 0;

  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const handled = await handleApiRequest(req, res);
        if (handled) return;
        serveStaticFile(options.distDir, req.url || '/', res);
      } catch (err) {
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: (err as Error).message }));
        }
      }
    });

    server.on('error', (err) => {
      reject(err);
    });

    server.listen(requestedPort, host, () => {
      const addr = server.address() as AddressInfo;
      const port = addr.port;
      const url = `http://${host}:${port}`;
      resolve({
        server,
        port,
        url,
        close: () =>
          new Promise<void>((resClose) => {
            server.close(() => resClose());
          }),
      });
    });
  });
}

// Ejecución directa CLI (`node dist-server/prodServer.mjs`)
const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  /prodServer\.(mjs|cjs|js|ts)$/i.test(process.argv[1]);

if (isDirectRun) {
  const distDir = path.resolve(process.cwd(), 'dist');
  const preferredPort = Number(process.env.PORT || 5179);
  startProductionServer({ distDir, host: '127.0.0.1', port: preferredPort })
    .catch(() => startProductionServer({ distDir, host: '127.0.0.1', port: 0 }))
    .then((running) => {
      console.log(`\n  🛰️  Ojo F3nix activo en: ${running.url}\n`);
    })
    .catch((err) => {
      console.error('Error iniciando Ojo F3nix:', err);
      process.exit(1);
    });
}
