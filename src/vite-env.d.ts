/// <reference types="vite/client" />

interface OjoUpdateProgressEvent {
  percent: number;
  downloadedMb: number;
  totalMb: number;
  status: 'downloading' | 'launching' | 'done' | 'error';
  message?: string;
}

interface OjoF3nixDesktopApi {
  isDesktop: boolean;
  downloadAndRunUpdate: (url: string, filename: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
  onUpdateProgress: (cb: (ev: OjoUpdateProgressEvent) => void) => () => void;
}

declare global {
  interface Window {
    ojoF3nixDesktop?: OjoF3nixDesktopApi;
  }
}

export {};
