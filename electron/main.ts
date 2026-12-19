import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { startProductionServer, type RunningServer } from '../server/prodServer';

let mainWindow: BrowserWindow | null = null;
let localServer: RunningServer | null = null;

const ALLOWED_UPDATE_PREFIX = 'https://github.com/f3nixhack/ojo-f3nix/releases/download/';

// Habilitar WebGL de alto rendimiento en CesiumJS
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-webgl');

ipcMain.handle(
  'ojo:download-update',
  async (event, payload: { url?: string; filename?: string }): Promise<{ ok: boolean; path?: string; error?: string }> => {
    const rawUrl = String(payload?.url || '').trim();
    if (!rawUrl.startsWith(ALLOWED_UPDATE_PREFIX)) {
      return { ok: false, error: 'URL de actualización no autorizada.' };
    }
    const safeName =
      String(payload?.filename || 'Ojo-F3nix-Update.exe')
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/^\.+/, '') || 'Ojo-F3nix-Update.exe';

    const destPath = path.join(app.getPath('downloads'), safeName);

    const sendProgress = (data: {
      percent: number;
      downloadedMb: number;
      totalMb: number;
      status: 'downloading' | 'launching' | 'done' | 'error';
      message?: string;
    }) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('ojo:update-progress', data);
      }
    };

    try {
      sendProgress({ percent: 0, downloadedMb: 0, totalMb: 0, status: 'downloading', message: 'Conectando con GitHub...' });

      const resp = await fetch(rawUrl, {
        redirect: 'follow',
        headers: { 'User-Agent': 'Ojo-F3nix-Updater/1.0' },
      });
      if (!resp.ok || !resp.body) {
        throw new Error(`Error HTTP ${resp.status} al descargar la actualización.`);
      }

      const totalBytes = Number(resp.headers.get('content-length') || 0);
      const totalMb = totalBytes > 0 ? +(totalBytes / (1024 * 1024)).toFixed(1) : 0;

      const fileStream = fs.createWriteStream(destPath);
      const nodeStream = Readable.fromWeb(resp.body as unknown as import('node:stream/web').ReadableStream);

      let downloadedBytes = 0;
      let lastEmit = 0;

      await new Promise<void>((resolve, reject) => {
        nodeStream.on('data', (chunk: Buffer) => {
          downloadedBytes += chunk.length;
          const now = Date.now();
          if (now - lastEmit > 160) {
            lastEmit = now;
            const downloadedMb = +(downloadedBytes / (1024 * 1024)).toFixed(1);
            const percent = totalBytes > 0 ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)) : 0;
            sendProgress({ percent, downloadedMb, totalMb, status: 'downloading' });
          }
        });
        nodeStream.on('error', reject);
        fileStream.on('error', reject);
        fileStream.on('finish', () => resolve());
        nodeStream.pipe(fileStream);
      });

      const finalMb = +(downloadedBytes / (1024 * 1024)).toFixed(1);
      sendProgress({
        percent: 100,
        downloadedMb: finalMb,
        totalMb: totalMb || finalMb,
        status: 'launching',
        message: 'Abriendo instalador...',
      });

      const openErr = await shell.openPath(destPath);
      if (openErr) {
        throw new Error(openErr);
      }

      sendProgress({
        percent: 100,
        downloadedMb: finalMb,
        totalMb: totalMb || finalMb,
        status: 'done',
        message: 'Instalador iniciado. Seguí los pasos en pantalla.',
      });

      return { ok: true, path: destPath };
    } catch (err) {
      const msg = (err as Error).message || 'Error descargando actualización.';
      sendProgress({ percent: 0, downloadedMb: 0, totalMb: 0, status: 'error', message: msg });
      return { ok: false, error: msg };
    }
  },
);

async function createMainWindow() {
  const distDir = path.join(__dirname, '..', 'dist');
  localServer = await startProductionServer({
    distDir,
    host: '127.0.0.1',
    port: 0,
  });

  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  const preloadPath = path.join(__dirname, 'preload.cjs');

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'Ojo F3nix — Centro de Operaciones 3D y Ciberseguridad',
    backgroundColor: '#04070f',
    autoHideMenuBar: true,
    icon: iconPath,
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
    },
  });

  // Abrir enlaces externos (NVD, USGS, Noticias, YouTube, GitHub) en el navegador predeterminado
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith(localServer?.url || '')) {
      shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(localServer.url);
}

// Evitar múltiples instancias abiertas al mismo tiempo
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(createMainWindow).catch((err) => {
    console.error('Error iniciando Ojo F3nix Desktop:', err);
    app.quit();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', async () => {
    if (localServer) {
      await localServer.close().catch(() => {});
      localServer = null;
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow().catch(() => {});
    }
  });
}
