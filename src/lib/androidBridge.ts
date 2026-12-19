export interface OjoF3nixAndroidBridge {
  isNativeApp?: () => boolean;
  isDebugBuild?: () => boolean;
  getAppVersion?: () => string;
  onWebAppReady?: () => void;
  preloadInterstitial?: () => void;
  maybeShowInterstitial?: (reason: string) => void;
  showRewardedAdFree?: () => void;
  getAdFreeMinutesRemaining?: () => number;
  isPrivacyOptionsRequired?: () => boolean;
  showPrivacyOptions?: () => void;
  requestInAppReview?: () => void;
  openExternalUrl?: (url: string) => void;
  shareText?: (title: string, text: string) => void;
}

declare global {
  interface Window {
    OjoF3nixAndroid?: OjoF3nixAndroidBridge;
    __OJO_F3NIX_API_BASE__?: string;
    __OJO_F3NIX_REWARD_CB__?: (granted: boolean, minutesRemaining: number) => void;
  }
}

export const PRODUCTION_API_BASE = 'https://ojo-f3nix-kvpr.vercel.app';

export function isAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.OjoF3nixAndroid?.isNativeApp?.()) return true;
  if (window.location.hostname === 'appassets.androidplatform.net') return true;
  return false;
}

export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  if (window.__OJO_F3NIX_API_BASE__) {
    return window.__OJO_F3NIX_API_BASE__.replace(/\/+$/, '');
  }
  if (isAndroidApp()) {
    return PRODUCTION_API_BASE;
  }
  return '';
}

/**
 * Installs a transparent fetch wrapper ONLY when running inside the Android
 * WebViewAssetLoader bundle so every relative `/api/...` request hits the
 * live Vercel backend automatically without changing individual call sites.
 */
export function initAndroidRuntimeBridge(): void {
  if (typeof window === 'undefined') return;
  const apiBase = getApiBaseUrl();
  if (!apiBase) return;

  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    try {
      if (typeof input === 'string' && input.startsWith('/api/')) {
        return originalFetch(`${apiBase}${input}`, init);
      }
      if (input instanceof URL && input.origin === window.location.origin && input.pathname.startsWith('/api/')) {
        return originalFetch(`${apiBase}${input.pathname}${input.search}`, init);
      }
      if (input instanceof Request) {
        const u = new URL(input.url);
        if (u.origin === window.location.origin && u.pathname.startsWith('/api/')) {
          return originalFetch(new Request(`${apiBase}${u.pathname}${u.search}`, input), init);
        }
      }
    } catch {
      // Fallback to original fetch
    }
    return originalFetch(input, init);
  };
}

export function notifyAndroidAppReady(): void {
  try {
    window.OjoF3nixAndroid?.onWebAppReady?.();
  } catch {}
}

export function preloadAndroidInterstitial(): void {
  try {
    window.OjoF3nixAndroid?.preloadInterstitial?.();
  } catch {}
}

export function maybeShowAndroidInterstitial(reason: string): void {
  try {
    window.OjoF3nixAndroid?.maybeShowInterstitial?.(reason);
  } catch {}
}

export function requestAndroidRewardedAdFree(cb?: (granted: boolean, minutesRemaining: number) => void): boolean {
  if (!window.OjoF3nixAndroid?.showRewardedAdFree) return false;
  if (cb) {
    window.__OJO_F3NIX_REWARD_CB__ = cb;
  }
  try {
    window.OjoF3nixAndroid.showRewardedAdFree();
    return true;
  } catch {
    return false;
  }
}

export function getAndroidAdFreeMinutes(): number {
  try {
    return window.OjoF3nixAndroid?.getAdFreeMinutesRemaining?.() ?? 0;
  } catch {
    return 0;
  }
}

export function isAndroidPrivacyOptionsRequired(): boolean {
  try {
    return Boolean(window.OjoF3nixAndroid?.isPrivacyOptionsRequired?.());
  } catch {
    return false;
  }
}

export function openAndroidPrivacyOptions(): void {
  try {
    window.OjoF3nixAndroid?.showPrivacyOptions?.();
  } catch {}
}

export function requestAndroidInAppReview(): void {
  try {
    window.OjoF3nixAndroid?.requestInAppReview?.();
  } catch {}
}

export function shareFromAndroidOrWeb(title: string, text: string): boolean {
  if (window.OjoF3nixAndroid?.shareText) {
    try {
      window.OjoF3nixAndroid.shareText(title, text);
      return true;
    } catch {}
  }
  return false;
}
