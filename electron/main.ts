import path from 'node:path';
import { app, BrowserWindow, shell } from 'electron';
import { startProductionServer, type RunningServer } from '../server/prodServer';

let mainWindow: BrowserWindow | null = null;
let localServer: RunningServer | null = null;

// Habilitar WebGL de alto rendimiento en CesiumJS
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-webgl');

async function createMainWindow() {
  const distDir = path.join(__dirname, '..', 'dist');
  localServer = await startProductionServer({
    distDir,
    host: '127.0.0.1',
    port: 0,
  });

  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');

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
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
    },
  });

  // Abrir enlaces externos (NVD, USGS, Noticias, YouTube) en el navegador predeterminado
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
