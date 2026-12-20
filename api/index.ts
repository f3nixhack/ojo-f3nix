import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleApiRequest } from '../server/devProxy.js';

function applyCdnCacheHeader(urlPath: string, res: ServerResponse) {
  if (
    urlPath.startsWith('/api/telegram-notify') ||
    urlPath.startsWith('/api/shodan-audit') ||
    urlPath.startsWith('/api/phishing-check') ||
    urlPath.startsWith('/api/pwned-range') ||
    urlPath.startsWith('/api/feeds/my-location') ||
    urlPath.startsWith('/api/feeds/flight-track')
  ) {
    res.setHeader('Cache-Control', 'no-store');
    return;
  }
  if (
    urlPath.startsWith('/api/feeds/cables') ||
    urlPath.startsWith('/api/feeds/landing-points') ||
    urlPath.startsWith('/api/feeds/gpsjam')
  ) {
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=7200');
    return;
  }
  if (
    urlPath.startsWith('/api/feeds/cameras') ||
    urlPath.startsWith('/api/feeds/cisa-kev') ||
    urlPath.startsWith('/api/feeds/launches') ||
    urlPath.startsWith('/api/feeds/radios') ||
    urlPath.startsWith('/api/feeds/tor-nodes') ||
    urlPath.startsWith('/api/feeds/firms-fires') ||
    urlPath.startsWith('/api/feeds/kiwi-sdr') ||
    urlPath.startsWith('/api/feeds/marine') ||
    urlPath.startsWith('/api/app/update-check')
  ) {
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=1200');
    return;
  }
  if (
    urlPath.startsWith('/api/feeds/flights') ||
    urlPath.startsWith('/api/feeds/military') ||
    urlPath.startsWith('/api/feeds/ships')
  ) {
    res.setHeader('Cache-Control', 'public, s-maxage=25, stale-while-revalidate=60');
    return;
  }
  if (urlPath.startsWith('/api/feeds/')) {
    res.setHeader('Cache-Control', 'public, s-maxage=180, stale-while-revalidate=360');
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const parsed = new URL(req.url || '/', 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__p');
  if (rewrittenPath) {
    parsed.searchParams.delete('__p');
    const cleanSub = rewrittenPath.replace(/^\/+/, '');
    const qs = parsed.searchParams.toString();
    req.url = `/api/${cleanSub}${qs ? `?${qs}` : ''}`;
  }

  const urlPath = req.url || '/';
  applyCdnCacheHeader(urlPath, res);
  const handled = await handleApiRequest(req, res);
  if (!handled && !res.headersSent) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: `Endpoint no encontrado: ${urlPath}` }));
  }
}
