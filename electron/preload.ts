import { contextBridge, ipcRenderer } from 'electron';

export interface UpdateProgressEvent {
  percent: number;
  downloadedMb: number;
  totalMb: number;
  status: 'downloading' | 'launching' | 'done' | 'error';
  message?: string;
}

contextBridge.exposeInMainWorld('ojoF3nixDesktop', {
  isDesktop: true,
  downloadAndRunUpdate: (url: string, filename: string): Promise<{ ok: boolean; path?: string; error?: string }> =>
    ipcRenderer.invoke('ojo:download-update', { url, filename }),
  onUpdateProgress: (cb: (ev: UpdateProgressEvent) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: UpdateProgressEvent) => cb(data);
    ipcRenderer.on('ojo:update-progress', handler);
    return () => {
      ipcRenderer.removeListener('ojo:update-progress', handler);
    };
  },
});
