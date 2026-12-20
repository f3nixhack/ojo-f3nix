import type { Plugin, ViteDevServer } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import { cellToBoundary, cellToLatLng } from 'h3-js';
import { resolveCountryCoords, resolvePlaceFromText, translateCountryFragment } from './geoCentroids.js';

const GITHUB_REPO = 'f3nixhack/ojo-f3nix';
const IS_PUBLIC_CLOUD = Boolean(process.env.VERCEL || process.env.RENDER || process.env.PUBLIC_WEB_MODE === '1');

let cachedLocalWindyKey: string | null = null;
function getServerWindyKey(): string {
  const fromEnv = (process.env.WINDY_WEBCAMS_API_KEY || '').trim();
  if (fromEnv) return fromEnv;
  if (cachedLocalWindyKey !== null) return cachedLocalWindyKey;
  try {
    const candidates = [
      path.resolve(process.cwd(), '.env.local'),
      path.resolve(process.cwd(), '.env'),
      typeof __dirname !== 'undefined' ? path.resolve(__dirname, '..', '.env.local') : '',
    ].filter(Boolean);
    for (const p of candidates) {
      if (!fs.existsSync(p)) continue;
      const raw = fs.readFileSync(p, 'utf8');
      const m = raw.match(/^\s*WINDY_WEBCAMS_API_KEY\s*=\s*(.+)\s*$/m);
      if (m?.[1]) {
        cachedLocalWindyKey = m[1].trim().replace(/^["']|["']$/g, '');
        return cachedLocalWindyKey;
      }
    }
  } catch {}
  cachedLocalWindyKey = '';
  return '';
}

function getCurrentAppVersion(): string {
  try {
    const candidates = [
      path.resolve(process.cwd(), 'package.json'),
      typeof __dirname !== 'undefined' ? path.resolve(__dirname, '..', 'package.json') : '',
    ].filter(Boolean);
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        const pkg = JSON.parse(fs.readFileSync(p, 'utf8')) as { version?: string };
        if (pkg.version) return pkg.version.replace(/^v/i, '');
      }
    }
  } catch {}
  return '1.0.0';
}

function isNewerSemver(latest: string, current: string): boolean {
  const a = latest.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const b = current.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    if (va > vb) return true;
    if (va < vb) return false;
  }
  return false;
}

async function handleAppUpdateCheck(force: boolean, res: ServerResponse) {
  const currentVersion = getCurrentAppVersion();
  const cacheKey = 'app:update-check';
  if (!force) {
    const cached = getCached<Record<string, unknown>>(cacheKey);
    if (cached) return sendJson(res, 200, cached);
  }

  const basePayload = {
    currentVersion,
    latestVersion: currentVersion,
    updateAvailable: false,
    releaseName: `Ojo F3nix v${currentVersion}`,
    releaseNotes: 'Tenés instalada la última versión disponible.',
    releaseUrl: `https://github.com/${GITHUB_REPO}/releases`,
    installerUrl: null as string | null,
    installerName: null as string | null,
    portableUrl: null as string | null,
    portableName: null as string | null,
    publishedAt: null as string | null,
    checkedAt: new Date().toISOString(),
  };

  try {
    const r = await fetchWithTimeout(
      `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `Ojo-F3nix/${currentVersion}`,
        },
      },
      7000,
    );
    if (r.ok) {
      const rel = (await r.json()) as {
        tag_name?: string;
        name?: string;
        body?: string;
        html_url?: string;
        published_at?: string;
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };
      const latestVersion = (rel.tag_name || currentVersion).replace(/^v/i, '');
      const assets = Array.isArray(rel.assets) ? rel.assets : [];
      const setupAsset = assets.find((a) => /setup.*\.exe$/i.test(a.name || ''));
      const portableAsset = assets.find((a) => /portable.*\.exe$/i.test(a.name || ''));
      const anyExe = assets.find((a) => /\.exe$/i.test(a.name || ''));

      const payload = {
        currentVersion,
        latestVersion,
        updateAvailable: isNewerSemver(latestVersion, currentVersion),
        releaseName: rel.name || `Ojo F3nix v${latestVersion}`,
        releaseNotes: (rel.body || '').trim() || `Nueva versión v${latestVersion} disponible en GitHub.`,
        releaseUrl: rel.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`,
        installerUrl: setupAsset?.browser_download_url || anyExe?.browser_download_url || null,
        installerName: setupAsset?.name || anyExe?.name || null,
        portableUrl: portableAsset?.browser_download_url || null,
        portableName: portableAsset?.name || null,
        publishedAt: rel.published_at || null,
        checkedAt: new Date().toISOString(),
      };
      setCached(cacheKey, payload, 15 * 60 * 1000);
      return sendJson(res, 200, payload);
    }
  } catch {
    // Sin conexión o sin release publicado aún
  }

  setCached(cacheKey, basePayload, 5 * 60 * 1000);
  return sendJson(res, 200, basePayload);
}

interface CacheEntry {
  expiresAt: number;
  data: unknown;
}

const cache = new Map<string, CacheEntry>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached(key: string, data: unknown, ttlMs: number): void {
  cache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.end(JSON.stringify(payload));
}

const IPV4_REGEX = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const DOMAIN_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9.-]{1,251}[a-zA-Z0-9]$/;

function isValidPublicIpv4(ip: string): boolean {
  const m = ip.match(IPV4_REGEX);
  if (!m) return false;
  const parts = m.slice(1).map(Number);
  if (parts.some((n) => n < 0 || n > 255)) return false;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a >= 224) return false;
  return true;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'User-Agent': 'GeoEye-F3nix/1.0 (+https://github.com/geoeye-f3nix)',
        ...(init.headers ?? {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function resolveDomain(domain: string): Promise<string | null> {
  const res = await fetchWithTimeout(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`,
    { headers: { Accept: 'application/dns-json' } },
    5000,
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { Answer?: Array<{ type: number; data: string }> };
  const answer = (data.Answer ?? []).find((a) => a.type === 1);
  return answer?.data ?? null;
}

async function queryDohRecords(name: string, type: 'MX' | 'NS' | 'TXT'): Promise<string[]> {
  try {
    const res = await fetchWithTimeout(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
      { headers: { Accept: 'application/dns-json' } },
      3500,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { Answer?: Array<{ data: string }> };
    return (data.Answer ?? []).map((a) => String(a.data ?? '').replace(/^"|"$/g, '').trim()).filter(Boolean);
  } catch {
    return [];
  }
}

async function fetchDnsSecurity(domain: string) {
  const [mx, ns, txt, dmarcTxt] = await Promise.all([
    queryDohRecords(domain, 'MX'),
    queryDohRecords(domain, 'NS'),
    queryDohRecords(domain, 'TXT'),
    queryDohRecords(`_dmarc.${domain}`, 'TXT'),
  ]);
  const spf = txt.some((t) => t.toLowerCase().includes('v=spf1'));
  const dmarc = dmarcTxt.some((t) => t.toLowerCase().includes('v=dmarc1'));
  return {
    mx: mx.slice(0, 4),
    ns: ns.slice(0, 4),
    spf,
    dmarc,
  };
}

async function fetchRdapInfo(ip: string) {
  try {
    const res = await fetchWithTimeout(`https://rdap.org/ip/${encodeURIComponent(ip)}`, {}, 4000);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      name?: string;
      handle?: string;
      startAddress?: string;
      endAddress?: string;
      cidr0_cidrs?: Array<{ v4prefix?: string; length?: number }>;
    };
    const cidrObj = data.cidr0_cidrs?.[0];
    const cidr =
      cidrObj?.v4prefix && cidrObj?.length !== undefined
        ? `${cidrObj.v4prefix}/${cidrObj.length}`
        : data.startAddress && data.endAddress
          ? `${data.startAddress} - ${data.endAddress}`
          : null;
    return {
      name: data.name ?? null,
      cidr,
      handle: data.handle ?? null,
    };
  } catch {
    return null;
  }
}

async function fetchHttpSecurityHeaders(domain: string) {
  try {
    const res = await fetchWithTimeout(`https://${domain}`, { method: 'HEAD', redirect: 'follow' }, 4000);
    const h = res.headers;
    return {
      server: h.get('server'),
      hsts: Boolean(h.get('strict-transport-security')),
      csp: Boolean(h.get('content-security-policy')),
      xfo: Boolean(h.get('x-frame-options')),
      xcto: Boolean(h.get('x-content-type-options')),
      status: res.status,
    };
  } catch {
    return null;
  }
}

async function translateEnToEs(text: string): Promise<string> {
  if (!text || text.length < 4) return text;
  try {
    const r = await fetchWithTimeout(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=es&dt=t&q=${encodeURIComponent(text.slice(0, 750))}`,
      {},
      3500,
    );
    if (!r.ok) return text;
    const j = (await r.json()) as unknown[];
    if (Array.isArray(j?.[0])) {
      const translated = (j[0] as unknown[][])
        .map((seg) => (Array.isArray(seg) ? String(seg[0] ?? '') : ''))
        .join('')
        .trim();
      return translated || text;
    }
  } catch {
    // fallback original
  }
  return text;
}

function severityToSpanish(sev: string): string {
  const u = sev.toUpperCase();
  if (u === 'CRITICAL') return 'CRÍTICA';
  if (u === 'HIGH') return 'ALTA';
  if (u === 'MEDIUM') return 'MEDIA';
  if (u === 'LOW') return 'BAJA';
  return 'DESCONOCIDA';
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]+>/g, '')
    .trim();
}

async function handleCveInfo(cveIdRaw: string, res: ServerResponse): Promise<void> {
  const cveId = cveIdRaw.trim().toUpperCase();
  if (!/^CVE-\d{4}-\d{4,7}$/.test(cveId)) {
    sendJson(res, 400, { error: 'Formato CVE inválido (ej: CVE-2024-3094)' });
    return;
  }
  const cacheKey = `cve:es:${cveId}`;
  const hit = getCached(cacheKey);
  if (hit) {
    sendJson(res, 200, hit);
    return;
  }

  try {
    const r = await fetchWithTimeout(
      `https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${encodeURIComponent(cveId)}`,
      {},
      6500,
    );
    if (r.ok) {
      const j = (await r.json()) as {
        vulnerabilities?: Array<{
          cve?: {
            published?: string;
            descriptions?: Array<{ lang?: string; value?: string }>;
            metrics?: {
              cvssMetricV31?: Array<{ cvssData?: { baseScore?: number; baseSeverity?: string } }>;
              cvssMetricV30?: Array<{ cvssData?: { baseScore?: number; baseSeverity?: string } }>;
              cvssMetricV2?: Array<{ cvssData?: { baseScore?: number }; baseSeverity?: string }>;
            };
          };
        }>;
      };
      const cve = j.vulnerabilities?.[0]?.cve;
      if (cve) {
        const esDesc = cve.descriptions?.find((d) => d.lang === 'es')?.value;
        const enDesc = cve.descriptions?.find((d) => d.lang === 'en')?.value;
        const desc = esDesc || (enDesc ? await translateEnToEs(enDesc) : 'Sin descripción disponible.');
        const m31 = cve.metrics?.cvssMetricV31?.[0]?.cvssData;
        const m30 = cve.metrics?.cvssMetricV30?.[0]?.cvssData;
        const m2 = cve.metrics?.cvssMetricV2?.[0];
        const score = m31?.baseScore ?? m30?.baseScore ?? m2?.cvssData?.baseScore ?? null;
        const severity = severityToSpanish(m31?.baseSeverity || m30?.baseSeverity || m2?.baseSeverity || 'UNKNOWN');
        const payload = {
          id: cveId,
          cvss: typeof score === 'number' ? score : null,
          severity,
          summary: desc,
          published: cve.published ?? null,
          source: 'NVD NIST',
        };
        setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
        sendJson(res, 200, payload);
        return;
      }
    }
  } catch {
    // Fall through to CIRCL
  }

  try {
    const r = await fetchWithTimeout(`https://cve.circl.lu/api/cve/${encodeURIComponent(cveId)}`, {}, 5500);
    if (r.ok) {
      const j = (await r.json()) as { cvss?: number; summary?: string; Published?: string };
      const score = typeof j.cvss === 'number' ? j.cvss : null;
      const severity =
        score === null ? 'DESCONOCIDA' : score >= 9 ? 'CRÍTICA' : score >= 7 ? 'ALTA' : score >= 4 ? 'MEDIA' : 'BAJA';
      const summary = j.summary ? await translateEnToEs(j.summary) : 'Sin resumen disponible.';
      const payload = {
        id: cveId,
        cvss: score,
        severity,
        summary,
        published: j.Published ?? null,
        source: 'CIRCL CVE',
      };
      setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
      sendJson(res, 200, payload);
      return;
    }
  } catch {
    // Ignore
  }

  sendJson(res, 200, {
    id: cveId,
    cvss: null,
    severity: 'DESCONOCIDA',
    summary: 'No se pudo consultar NVD/CIRCL en este momento. Abrí el enlace directo a NVD.',
    published: null,
    source: 'sin conexión',
  });
}

async function fetchDirectTlsInfo(domain: string): Promise<{ ssl_expires_at: string | null; ssl_issuer: string | null }> {
  return new Promise((resolve) => {
    try {
      const sock = tls.connect(
        {
          host: domain,
          port: 443,
          servername: domain,
          rejectUnauthorized: false,
          timeout: 3000,
        },
        () => {
          const cert = sock.getPeerCertificate();
          sock.end();
          if (cert && cert.valid_to) {
            const parsedDate = new Date(cert.valid_to);
            const issuerObj = cert.issuer as Record<string, string | string[]> | undefined;
            const rawIssuer = issuerObj?.O || issuerObj?.CN || null;
            resolve({
              ssl_expires_at: Number.isNaN(parsedDate.getTime()) ? null : parsedDate.toISOString(),
              ssl_issuer: Array.isArray(rawIssuer) ? rawIssuer[0] : rawIssuer,
            });
          } else {
            resolve({ ssl_expires_at: null, ssl_issuer: null });
          }
        },
      );
      sock.on('error', () => resolve({ ssl_expires_at: null, ssl_issuer: null }));
      sock.on('timeout', () => {
        sock.destroy();
        resolve({ ssl_expires_at: null, ssl_issuer: null });
      });
    } catch {
      resolve({ ssl_expires_at: null, ssl_issuer: null });
    }
  });
}

async function fetchSslInfo(domain: string): Promise<{ ssl_expires_at: string | null; ssl_issuer: string | null }> {
  // 1. Handshake TLS directo (~150ms, certificado real en vivo sin depender de timeouts de crt.sh)
  const direct = await fetchDirectTlsInfo(domain);
  if (direct.ssl_expires_at) return direct;

  // 2. Respaldo vía crt.sh si el puerto 443 no respondió
  try {
    const res = await fetchWithTimeout(`https://crt.sh/?q=${encodeURIComponent(domain)}&output=json`, {}, 4500);
    if (!res.ok) return { ssl_expires_at: null, ssl_issuer: null };
    const certs = (await res.json()) as Array<{ not_after?: string; issuer_name?: string }>;
    if (!Array.isArray(certs) || certs.length === 0) return { ssl_expires_at: null, ssl_issuer: null };
    const sorted = certs
      .filter((c) => c.not_after)
      .sort((a, b) => new Date(b.not_after!).getTime() - new Date(a.not_after!).getTime());
    const latest = sorted[0];
    return {
      ssl_expires_at: latest?.not_after ?? null,
      ssl_issuer: latest?.issuer_name ?? null,
    };
  } catch {
    return { ssl_expires_at: null, ssl_issuer: null };
  }
}

function computeRiskLevel(ports: number[], cves: string[]): 'low' | 'medium' | 'high' | 'critical' {
  const riskyPorts = new Set([21, 23, 445, 3389, 5900, 6379, 9200, 27017]);
  const hasRiskyPort = ports.some((p) => riskyPorts.has(p));
  if (cves.length >= 5 || (cves.length >= 1 && hasRiskyPort)) return 'critical';
  if (cves.length >= 1 || hasRiskyPort) return 'high';
  if (ports.length >= 5) return 'medium';
  return 'low';
}

function isPrivateLanIpv4(ip: string): boolean {
  const m = ip.match(IPV4_REGEX);
  if (!m) return false;
  const parts = m.slice(1).map(Number);
  if (parts.some((n) => n < 0 || n > 255)) return false;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

function probeLocalTcpPort(host: string, port: number, timeoutMs = 450): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    let done = false;
    const finish = (open: boolean) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve(open);
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
    sock.connect(port, host);
  });
}

async function getBlocklistIpSet(): Promise<Set<string>> {
  const hit = getCached<Set<string>>('rep:blocklist-set');
  if (hit) return hit;
  const set = new Set<string>();
  const [blRes, feodoRes] = await Promise.all([
    fetchWithTimeout('https://lists.blocklist.de/lists/all.txt', {}, 6000).catch(() => null),
    fetchWithTimeout('https://feodotracker.abuse.ch/downloads/ipblocklist_recommended.json', {}, 5000).catch(() => null),
  ]);
  if (blRes && blRes.ok) {
    const txt = await blRes.text();
    txt.split(/\r?\n/).forEach((line) => {
      const ip = line.trim();
      if (ip) set.add(ip);
    });
  }
  if (feodoRes && feodoRes.ok) {
    try {
      const list = (await feodoRes.json()) as Array<{ ip_address?: string }>;
      if (Array.isArray(list)) list.forEach((x) => x.ip_address && set.add(x.ip_address));
    } catch {}
  }
  setCached('rep:blocklist-set', set, 30 * 60 * 1000);
  return set;
}

async function getCisaKevSet(): Promise<Set<string>> {
  const hit = getCached<Set<string>>('rep:cisa-kev-set');
  if (hit) return hit;
  const set = new Set<string>();
  try {
    const r = await fetchWithTimeout(
      'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
      {},
      7000,
    );
    if (r.ok) {
      const j = (await r.json()) as { vulnerabilities?: Array<{ cveID?: string }> };
      (j.vulnerabilities ?? []).forEach((v) => v.cveID && set.add(v.cveID.toUpperCase()));
    }
  } catch {}
  setCached('rep:cisa-kev-set', set, 6 * 60 * 60 * 1000);
  return set;
}

interface TorNodeRecord {
  id: string;
  nickname: string;
  ip: string;
  country: string;
  countryCode: string;
  asName: string;
  bandwidthMbps: number;
  lat: number;
  lon: number;
  flags: string[];
}

async function getTorExitData(): Promise<{ nodes: TorNodeRecord[]; ipSet: Set<string> }> {
  const hit = getCached<{ nodes: TorNodeRecord[]; ipSet: Set<string> }>('feed:tor-exits');
  if (hit) return hit;
  const nodes: TorNodeRecord[] = [];
  const ipSet = new Set<string>();
  try {
    const r = await fetchWithTimeout(
      'https://onionoo.torproject.org/details?running=true&flag=Exit&order=-consensus_weight&limit=90&fields=nickname,fingerprint,or_addresses,exit_addresses,country,country_name,latitude,longitude,observed_bandwidth,flags,as_name',
      {},
      8000,
    );
    if (r.ok) {
      const j = (await r.json()) as {
        relays?: Array<{
          nickname?: string;
          fingerprint?: string;
          or_addresses?: string[];
          exit_addresses?: string[];
          country?: string;
          country_name?: string;
          latitude?: number;
          longitude?: number;
          observed_bandwidth?: number;
          flags?: string[];
          as_name?: string;
        }>;
      };
      for (const rel of j.relays ?? []) {
        const rawIps: string[] = [];
        for (const addr of [...(rel.exit_addresses ?? []), ...(rel.or_addresses ?? [])]) {
          const m = addr.match(/^(\d{1,3}(?:\.\d{1,3}){3})/);
          if (m) {
            rawIps.push(m[1]);
            ipSet.add(m[1]);
          }
        }
        const primaryIp = rawIps[0] || '';
        const cc = (rel.country || '??').toUpperCase();
        let lat = typeof rel.latitude === 'number' ? rel.latitude : NaN;
        let lon = typeof rel.longitude === 'number' ? rel.longitude : NaN;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
          const fallback = resolveCountryCoords(cc);
          if (fallback) {
            lat = fallback[0] + (Math.random() - 0.5) * 1.4;
            lon = fallback[1] + (Math.random() - 0.5) * 1.4;
          }
        }
        if (Number.isFinite(lat) && Number.isFinite(lon) && primaryIp) {
          nodes.push({
            id: rel.fingerprint || `tor-${nodes.length}`,
            nickname: rel.nickname || 'TorRelay',
            ip: primaryIp,
            country: translateCountryFragment(rel.country_name || cc),
            countryCode: cc,
            asName: rel.as_name || 'Red Tor',
            bandwidthMbps: Math.round(((rel.observed_bandwidth || 0) * 8) / 1_000_000),
            lat,
            lon,
            flags: Array.isArray(rel.flags) ? rel.flags : ['Exit'],
          });
        }
      }
    }
  } catch {}
  const data = { nodes, ipSet };
  setCached('feed:tor-exits', data, 30 * 60 * 1000);
  return data;
}

async function getPhishingMalwareSets(): Promise<{
  openPhishUrls: Map<string, string>;
  openPhishDomains: Set<string>;
  urlhausDomains: Set<string>;
  phishFilterDomains: Set<string>;
}> {
  const hit = getCached<{
    openPhishUrls: Map<string, string>;
    openPhishDomains: Set<string>;
    urlhausDomains: Set<string>;
    phishFilterDomains: Set<string>;
  }>('rep:phish-malware-sets');
  if (hit) return hit;

  const openPhishUrls = new Map<string, string>();
  const openPhishDomains = new Set<string>();
  const urlhausDomains = new Set<string>();
  const phishFilterDomains = new Set<string>();

  const [opRes, uhRes, pfRes] = await Promise.all([
    fetchWithTimeout('https://openphish.com/feed.txt', {}, 6000)
      .catch(() => null)
      .then((r) => (r && r.ok ? r : fetchWithTimeout('https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt', {}, 6000).catch(() => null))),
    fetchWithTimeout('https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-domains-online.txt', {}, 6500).catch(() => null),
    fetchWithTimeout('https://malware-filter.gitlab.io/malware-filter/phishing-filter-domains.txt', {}, 6500).catch(() => null),
  ]);

  if (opRes && opRes.ok) {
    const txt = await opRes.text();
    for (const line of txt.split(/\r?\n/)) {
      const u = line.trim();
      if (!u || !u.startsWith('http')) continue;
      try {
        const host = new URL(u).hostname.toLowerCase();
        openPhishDomains.add(host);
        if (!openPhishUrls.has(host)) openPhishUrls.set(host, u);
      } catch {}
    }
  }
  if (uhRes && uhRes.ok) {
    const txt = await uhRes.text();
    for (const line of txt.split(/\r?\n/)) {
      const d = line.trim().toLowerCase();
      if (!d || d.startsWith('#') || d.startsWith('!')) continue;
      urlhausDomains.add(d);
    }
  }
  if (pfRes && pfRes.ok) {
    const txt = await pfRes.text();
    for (const line of txt.split(/\r?\n/)) {
      const d = line.trim().toLowerCase();
      if (!d || d.startsWith('#') || d.startsWith('!')) continue;
      phishFilterDomains.add(d);
    }
  }

  const bundle = { openPhishUrls, openPhishDomains, urlhausDomains, phishFilterDomains };
  setCached('rep:phish-malware-sets', bundle, 30 * 60 * 1000);
  return bundle;
}

async function handlePhishingCheck(rawInput: string, res: ServerResponse) {
  const input = rawInput.trim();
  if (!input) {
    sendJson(res, 400, { error: 'Pegá una URL, dominio o IP para verificar.' });
    return;
  }

  let domain = input;
  try {
    const parsed = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    domain = parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    domain = input.replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].toLowerCase().replace(/^www\./, '');
  }

  if (!domain) {
    sendJson(res, 400, { error: 'Formato inválido. Probá con un dominio o URL (ej: ejemplo.com).' });
    return;
  }

  const [sets, blocklistSet, torData] = await Promise.all([
    getPhishingMalwareSets(),
    getBlocklistIpSet(),
    getTorExitData(),
  ]);

  let ip: string | null = IPV4_REGEX.test(domain) ? domain : null;
  if (!ip && DOMAIN_REGEX.test(domain)) {
    ip = await resolveDomain(domain).catch(() => null);
  }

  const sources: string[] = [];
  let matchedUrl: string | null = null;

  const checkDomainVariants = (set: Set<string>) =>
    set.has(domain) || set.has(`www.${domain}`);

  if (checkDomainVariants(sets.openPhishDomains)) {
    sources.push('OpenPhish (Phishing activo hoy)');
    matchedUrl = sets.openPhishUrls.get(domain) || sets.openPhishUrls.get(`www.${domain}`) || null;
  }
  if (checkDomainVariants(sets.urlhausDomains)) {
    sources.push('URLhaus / abuse.ch (Distribución de Malware)');
  }
  if (checkDomainVariants(sets.phishFilterDomains)) {
    sources.push('Phishing Domains Blocklist (Sitio fraudulento)');
  }
  if (ip && blocklistSet.has(ip)) {
    sources.push('Blocklist.de / abuse.ch Feodo (IP atacante reportada)');
  }

  const isTorExit = Boolean(ip && torData.ipSet.has(ip));

  const suspiciousReasons: string[] = [];
  if (sources.length === 0) {
    if (/(login|signin|verify|cuenta|banco|mercadopago|afip|paypal|appleid|whatsapp).*\.(xyz|top|tk|ml|ga|cf|gq|buzz|click|club|online)$/i.test(domain)) {
      suspiciousReasons.push('Patrón típico de suplantación en dominio barato');
    }
    if ((domain.match(/-/g) || []).length >= 4) {
      suspiciousReasons.push('Demasiados guiones en el dominio (patrón sospechoso)');
    }
  }

  const verdict: 'safe' | 'suspicious' | 'malicious' =
    sources.length > 0 ? 'malicious' : suspiciousReasons.length > 0 ? 'suspicious' : 'safe';

  const verdictEs =
    verdict === 'malicious'
      ? 'PELIGRO: Phishing o Malware detectado en listas en vivo'
      : verdict === 'suspicious'
        ? 'PRECAUCIÓN: Dominio con señales sospechosas'
        : 'SIN REPORTES: Limpio en OpenPhish, URLhaus y Blocklist';

  sendJson(res, 200, {
    input,
    domain,
    ip,
    verdict,
    verdictEs,
    sources: sources.length > 0 ? sources : suspiciousReasons,
    matchedUrl,
    isTorExit,
    checkedAt: new Date().toISOString(),
  });
}

async function handleShodanAudit(targetParam: string, res: ServerResponse, req?: IncomingMessage): Promise<void> {
  let cleaned = targetParam
    .trim()
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split(':')[0]
    .toLowerCase();

  if (!cleaned) {
    sendJson(res, 400, { error: 'Ingresá una IP (pública o local) o dominio válido (ej: 1.1.1.1 o cloudflare.com)' });
    return;
  }

  // Atajo "me" / "mi-ip": en web pública usa la IP real del visitante (x-forwarded-for); en local usa ipwho.is
  if (cleaned === 'me' || cleaned === 'myip' || cleaned === 'mi-ip') {
    const xff = req?.headers?.['x-forwarded-for'];
    const realIpHeader = req?.headers?.['x-real-ip'];
    const candidate =
      (Array.isArray(xff) ? xff[0] : xff)?.split(',')[0]?.trim() ||
      (Array.isArray(realIpHeader) ? realIpHeader[0] : realIpHeader)?.trim() ||
      '';
    if (IS_PUBLIC_CLOUD && candidate && IPV4_REGEX.test(candidate) && !isPrivateLanIpv4(candidate)) {
      cleaned = candidate;
    } else {
      try {
        const meRes = await fetchWithTimeout('https://ipwho.is/', {}, 6000);
        const meGeo = meRes.ok ? ((await meRes.json()) as { ip?: string }) : {};
        if (!meGeo.ip || !IPV4_REGEX.test(meGeo.ip)) {
          sendJson(res, 502, { error: 'No se pudo detectar tu IP pública en este momento.' });
          return;
        }
        cleaned = meGeo.ip;
      } catch {
        sendJson(res, 502, { error: 'No se pudo detectar tu IP pública en este momento.' });
        return;
      }
    }
  }

  // Protección SSRF en modo web pública (nube): bloquear IPs privadas/internas del servidor
  if (IS_PUBLIC_CLOUD && (cleaned === 'localhost' || isPrivateLanIpv4(cleaned))) {
    sendJson(res, 400, {
      error:
        'En la web pública solo se auditan IPs y dominios públicos. Para escanear tu red local (192.168.x.x), descargá la app Windows (.exe) gratis desde GitHub.',
    });
    return;
  }

  const cacheKey = `shodan:${cleaned}`;
  const hit = getCached(cacheKey);
  if (hit) {
    sendJson(res, 200, hit);
    return;
  }

  // Si es una IP privada de tu red local (192.168.x.x / 10.x.x.x / 127.0.0.1),
  // escaneamos puertos locales comunes + la geolocalizamos usando tu IP pública WAN real.
  if (isPrivateLanIpv4(cleaned)) {
    const lanPorts = [22, 53, 80, 443, 554, 3389, 8080, 8443];
    const [portChecks, wanRes] = await Promise.all([
      Promise.all(lanPorts.map(async (p) => ((await probeLocalTcpPort(cleaned, p)) ? p : null))),
      fetchWithTimeout('https://ipwho.is/', {}, 6000).catch(() => null),
    ]);
    const openPorts = portChecks.filter((p): p is number => p !== null);
    const wanGeo =
      wanRes && wanRes.ok
        ? ((await wanRes.json()) as {
            ip?: string;
            latitude?: number;
            longitude?: number;
            city?: string;
            country_code?: string;
            country?: string;
            connection?: { org?: string; isp?: string; asn?: number };
          })
        : {};

    const result = {
      target: cleaned,
      ip_address: cleaned,
      open_ports: openPorts,
      cves: [],
      cpes: [],
      tags: ['lan-local', ...(wanGeo.ip ? [`wan:${wanGeo.ip}`] : [])],
      hostnames: wanGeo.ip ? [`WAN Pública: ${wanGeo.ip}`] : ['Red Local (RFC1918)'],
      lat: typeof wanGeo.latitude === 'number' ? wanGeo.latitude : -34.6037,
      lon: typeof wanGeo.longitude === 'number' ? wanGeo.longitude : -58.3816,
      city: wanGeo.city ? `${wanGeo.city} (Red Local LAN)` : 'Red Local LAN',
      country_code: wanGeo.country_code || 'AR',
      country: wanGeo.country || 'Local',
      org: wanGeo.connection?.isp || wanGeo.connection?.org || 'Router / Red Local',
      asn: wanGeo.connection?.asn ? `AS${wanGeo.connection.asn}` : 'LAN',
      ssl_expires_at: null,
      ssl_issuer: null,
      risk_level: computeRiskLevel(openPorts, []),
      indexed_by_shodan: false,
      last_scanned_at: new Date().toISOString(),
    };
    setCached(cacheKey, result, 60 * 1000);
    sendJson(res, 200, result);
    return;
  }

  let ip = cleaned;
  let domain: string | null = null;

  if (!IPV4_REGEX.test(cleaned)) {
    if (!DOMAIN_REGEX.test(cleaned)) {
      sendJson(res, 400, { error: 'Formato inválido: usá una IPv4 o un nombre de dominio.' });
      return;
    }
    domain = cleaned;
    const resolved = await resolveDomain(domain);
    if (!resolved) {
      sendJson(res, 404, { error: `No se pudo resolver registro DNS (A) para ${domain}` });
      return;
    }
    ip = resolved;
  }

  if (!isValidPublicIpv4(ip)) {
    sendJson(res, 400, { error: 'IP reservada/multicast no auditable.' });
    return;
  }

  const [shodanRes, geoRes, sslInfo, rdap, dnsSecurity, httpHeaders, blocklistSet, kevSet, torData] = await Promise.all([
    fetchWithTimeout(`https://internetdb.shodan.io/${encodeURIComponent(ip)}`, {}, 7000).catch(() => null),
    fetchWithTimeout(`https://ipwho.is/${encodeURIComponent(ip)}`, {}, 6000).catch(() => null),
    domain ? fetchSslInfo(domain) : Promise.resolve({ ssl_expires_at: null, ssl_issuer: null }),
    fetchRdapInfo(ip),
    domain ? fetchDnsSecurity(domain) : Promise.resolve(null),
    domain ? fetchHttpSecurityHeaders(domain) : Promise.resolve(null),
    getBlocklistIpSet(),
    getCisaKevSet(),
    getTorExitData(),
  ]);

  const shodanData =
    shodanRes && shodanRes.ok
      ? ((await shodanRes.json()) as {
          ports?: number[];
          vulns?: string[];
          cpes?: string[];
          tags?: string[];
          hostnames?: string[];
        })
      : { ports: [], vulns: [], cpes: [], tags: [], hostnames: [] };

  const geoData =
    geoRes && geoRes.ok
      ? ((await geoRes.json()) as {
          latitude?: number;
          longitude?: number;
          city?: string;
          country_code?: string;
          country?: string;
          connection?: { org?: string; isp?: string; asn?: number };
        })
      : {};

  const openPorts = Array.isArray(shodanData.ports) ? shodanData.ports : [];
  const cves = Array.isArray(shodanData.vulns) ? shodanData.vulns : [];
  const cpes = Array.isArray(shodanData.cpes) ? shodanData.cpes : [];
  const tags = Array.isArray(shodanData.tags) ? shodanData.tags : [];
  const hostnames = Array.isArray(shodanData.hostnames) ? shodanData.hostnames : [];

  const inBlocklist = blocklistSet.has(ip);
  const kevCves = cves.filter((c) => kevSet.has(c.toUpperCase()));
  const isTorExit = torData.ipSet.has(ip);
  const repSources = [
    ...(inBlocklist ? ['Blocklist.de / abuse.ch'] : []),
    ...(isTorExit ? ['Nodo de Salida Tor'] : []),
  ];

  const result = {
    target: cleaned,
    ip_address: ip,
    open_ports: openPorts,
    cves,
    cpes,
    tags,
    hostnames,
    lat: typeof geoData.latitude === 'number' ? geoData.latitude : -34.6037,
    lon: typeof geoData.longitude === 'number' ? geoData.longitude : -58.3816,
    city: geoData.city || 'Anycast Global / Desconocida',
    country_code: geoData.country_code || '??',
    country: geoData.country || 'Desconocido',
    org: geoData.connection?.org || geoData.connection?.isp || 'ASN Público',
    asn: geoData.connection?.asn ? `AS${geoData.connection.asn}` : null,
    ssl_expires_at: sslInfo.ssl_expires_at,
    ssl_issuer: sslInfo.ssl_issuer,
    risk_level: kevCves.length > 0 || inBlocklist ? 'critical' : computeRiskLevel(openPorts, cves),
    indexed_by_shodan: Boolean(shodanRes && shodanRes.ok),
    last_scanned_at: new Date().toISOString(),
    rdap,
    dns_security: dnsSecurity,
    http_headers: httpHeaders,
    reputation: {
      listed: inBlocklist,
      sources: repSources,
      kevCves,
      isTorExit,
    },
    source_tag: 'shodan',
  };

  setCached(cacheKey, result, 5 * 60 * 1000);
  sendJson(res, 200, result);
}

const FALLBACK_TLES = `ISS (ZARYA)
1 25544U 98067A   26350.50000000  .00016717  00000-0  30120-3 0  9994
2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49815341482012
CSS (TIANHE)
1 48274U 21035A   26350.50000000  .00021000  00000-0  24500-3 0  9991
2 48274  41.4742 112.1430 0004810  85.1120 274.9800 15.59120140318201
HST (HUBBLE)
1 20580U 90037B   26350.50000000  .00001800  00000-0  91000-4 0  9995
2 20580  28.4691  64.3210 0002810 212.1100 147.9500 15.09281420987112
NOAA 20 (JPSS-1)
1 43013U 17073A   26350.50000000  .00000120  00000-0  72000-4 0  9993
2 43013  98.7421  42.1920 0001420  90.1200 269.9800 14.19551200465109
SENTINEL-2A
1 40697U 15028A   26350.50000000  .00000095  00000-0  49000-4 0  9998
2 40697  98.5680  71.4410 0001310  92.1100 268.0200 14.30818120598123
SAOCOM 1A (CONAE AR)
1 43641U 18076A   26350.50000000  .00000410  00000-0  51000-4 0  9990
2 43641  97.8910 315.1200 0001800  91.4200 268.7100 14.82510420442100`;

const FALLBACK_CABLES = {
  type: 'FeatureCollection',
  source: 'fallback-backbone',
  features: [
    {
      type: 'Feature',
      properties: { id: 'firmina', name: 'Firmina (Google — Las Toninas ↔ Myrtle Beach)', color: '#22d3ee' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [-56.69, -36.48],
          [-53.2, -35.1],
          [-46.3, -24.0],
          [-38.5, -3.7],
          [-50.0, 12.0],
          [-68.0, 26.0],
          [-78.88, 33.68],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'malbec', name: 'Malbec (GlobeNet/Meta — Las Toninas ↔ Rio/SP)', color: '#38bdf8' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [-56.69, -36.48],
          [-51.8, -32.2],
          [-46.33, -23.96],
          [-43.17, -22.9],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'sam1', name: 'SAm-1 (Telxius — Anillo Sudamérica ↔ Miami)', color: '#06b6d4' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [-56.69, -36.48],
          [-43.2, -23.0],
          [-34.9, -8.0],
          [-66.1, 18.46],
          [-80.19, 25.76],
          [-79.9, 9.0],
          [-77.04, -12.04],
          [-71.6, -33.04],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'ellalink', name: 'EllaLink (Fortaleza ↔ Sines, Europa)', color: '#818cf8' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [-38.54, -3.73],
          [-26.5, 14.5],
          [-16.9, 32.6],
          [-8.87, 37.95],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'marea', name: 'MAREA (Virginia Beach ↔ Bilbao)', color: '#2dd4bf' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [-75.97, 36.85],
          [-55.0, 41.2],
          [-30.0, 43.0],
          [-2.93, 43.26],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'faster', name: 'FASTER (Oregon ↔ Chikura, Japón)', color: '#38bdf8' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [-124.4, 43.1],
          [-155.0, 42.5],
          [-179.5, 40.0],
          [160.0, 37.5],
          [139.95, 34.97],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'equiano', name: 'Equiano (Lisboa ↔ Ciudad del Cabo)', color: '#a78bfa' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [-9.14, 38.72],
          [-17.44, 14.69],
          [3.38, 6.52],
          [13.23, -8.83],
          [18.42, -33.92],
        ],
      },
    },
  ],
};

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(Buffer.from(c)));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

async function handleSubdomains(domainRaw: string, res: ServerResponse): Promise<void> {
  const domain = domainRaw
    .trim()
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split(':')[0]
    .toLowerCase();

  if (!DOMAIN_REGEX.test(domain) || IPV4_REGEX.test(domain)) {
    sendJson(res, 400, { error: 'Ingresá un nombre de dominio válido (ej: cloudflare.com o github.com).' });
    return;
  }

  const cacheKey = `subdomains:${domain}`;
  const hit = getCached(cacheKey);
  if (hit) return sendJson(res, 200, hit);

  const rootIp = await resolveDomain(domain);
  const rootGeoRes = rootIp
    ? await fetchWithTimeout(`https://ipwho.is/${encodeURIComponent(rootIp)}`, {}, 5000).catch(() => null)
    : null;
  const rootGeo = rootGeoRes && rootGeoRes.ok ? ((await rootGeoRes.json()) as { latitude?: number; longitude?: number }) : {};
  const rootLat = typeof rootGeo.latitude === 'number' ? rootGeo.latitude : 37.77;
  const rootLon = typeof rootGeo.longitude === 'number' ? rootGeo.longitude : -122.41;

  // 1. Subdominios públicos vía crt.sh (rápido 3.5s) + lista estándar de infraestructura vía Cloudflare DoH
  const subCandidates = new Set<string>([
    `www.${domain}`,
    `api.${domain}`,
    `mail.${domain}`,
    `cdn.${domain}`,
    `app.${domain}`,
    `docs.${domain}`,
    `status.${domain}`,
    `blog.${domain}`,
    `auth.${domain}`,
    `portal.${domain}`,
    `vpn.${domain}`,
    `ns1.${domain}`,
    `mx.${domain}`,
    `dev.${domain}`,
    `cloud.${domain}`,
    `admin.${domain}`,
  ]);

  try {
    const crt = await fetchWithTimeout(`https://crt.sh/?q=%25.${encodeURIComponent(domain)}&output=json`, {}, 3800);
    if (crt.ok) {
      const rows = (await crt.json()) as Array<{ name_value?: string }>;
      if (Array.isArray(rows)) {
        for (const r of rows.slice(0, 60)) {
          const names = String(r.name_value ?? '').split(/\r?\n/);
          for (const n of names) {
            const clean = n.trim().toLowerCase().replace(/^\*\./, '');
            if (clean.endsWith(`.${domain}`) && !clean.includes('*') && DOMAIN_REGEX.test(clean)) {
              subCandidates.add(clean);
              if (subCandidates.size >= 28) break;
            }
          }
          if (subCandidates.size >= 28) break;
        }
      }
    }
  } catch {
    // Ignore crt.sh timeout; DoH fallback candidates still resolve fast
  }

  // 2. Resolver DNS (A) en paralelo
  const resolvedList = await Promise.all(
    Array.from(subCandidates).map(async (sub) => {
      const ip = await resolveDomain(sub);
      return ip && isValidPublicIpv4(ip) ? { sub, ip } : null;
    }),
  );

  // Deduplicar por subdominio y limitar a 12 nodos distintos para mapa 3D limpio
  const valid = resolvedList.filter((x): x is { sub: string; ip: string } => Boolean(x)).slice(0, 12);
  const ipGeoCache = new Map<string, { lat: number; lon: number; city: string; cc: string; org: string }>();

  const uniqueIps = Array.from(new Set(valid.map((v) => v.ip))).slice(0, 10);
  await Promise.all(
    uniqueIps.map(async (ip) => {
      try {
        const g = await fetchWithTimeout(`https://ipwho.is/${encodeURIComponent(ip)}`, {}, 4500);
        const geo = g.ok
          ? ((await g.json()) as {
              latitude?: number;
              longitude?: number;
              city?: string;
              country_code?: string;
              connection?: { org?: string; isp?: string };
            })
          : {};
        if (typeof geo.latitude === 'number' && typeof geo.longitude === 'number') {
          ipGeoCache.set(ip, {
            lat: geo.latitude,
            lon: geo.longitude,
            city: geo.city || 'Edge PoP',
            cc: geo.country_code || '??',
            org: geo.connection?.org || geo.connection?.isp || 'ASN',
          });
        }
      } catch {
        // Ignore
      }
    }),
  );

  const nodes = valid
    .map((v, idx) => {
      const g = ipGeoCache.get(v.ip);
      if (!g) return null;
      // Pequeño jitter determinístico (0.12°) si varios subdominios comparten misma IP para que se distingan en 3D
      const jitterLat = ((idx % 4) - 1.5) * 0.14;
      const jitterLon = (Math.floor(idx / 4) - 1) * 0.18;
      return {
        id: `sub-${v.sub}`,
        subdomain: v.sub,
        rootDomain: domain,
        ip: v.ip,
        lat: g.lat + jitterLat,
        lon: g.lon + jitterLon,
        city: g.city,
        country_code: g.cc,
        org: g.org,
        rootLat,
        rootLon,
      };
    })
    .filter(Boolean);

  const payload = { rootDomain: domain, rootIp, rootLat, rootLon, nodes };
  setCached(cacheKey, payload, 10 * 60 * 1000);
  sendJson(res, 200, payload);
}

async function handleTelegramNotify(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  const body = await readJsonBody(req);
  const botToken = String(body.botToken ?? '').trim();
  const chatId = String(body.chatId ?? '').trim();
  const text = String(body.text ?? '').trim();
  if (!botToken || !chatId || !text) {
    sendJson(res, 400, { error: 'Faltan botToken, chatId o text.' });
    return;
  }
  try {
    const r = await fetchWithTimeout(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      },
      7000,
    );
    const j = (await r.json()) as { ok?: boolean; description?: string };
    if (!r.ok || !j.ok) {
      sendJson(res, 400, { error: j.description || `Telegram HTTP ${r.status}` });
      return;
    }
    sendJson(res, 200, { ok: true });
  } catch (e) {
    sendJson(res, 502, { error: (e as Error).message });
  }
}

async function fetchMarineAtPoint(
  lat: number,
  lon: number,
): Promise<{ waveHeightM: number | null; wavePeriodS: number | null; waveDir: string | null; seaTempC: number | null } | null> {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const degToDir = (deg: number) => dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
  try {
    const r = await fetchWithTimeout(
      `https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=wave_height,wave_direction,wave_period,sea_surface_temperature`,
      {},
      4500,
    );
    if (!r.ok) return null;
    const j = (await r.json()) as {
      current?: {
        wave_height?: number | null;
        wave_direction?: number | null;
        wave_period?: number | null;
        sea_surface_temperature?: number | null;
      };
    };
    const c = j.current;
    if (!c) return null;
    const waveHeightM = typeof c.wave_height === 'number' ? Number(c.wave_height.toFixed(2)) : null;
    const wavePeriodS = typeof c.wave_period === 'number' ? Number(c.wave_period.toFixed(1)) : null;
    const waveDir = typeof c.wave_direction === 'number' ? degToDir(c.wave_direction) : null;
    const seaTempC = typeof c.sea_surface_temperature === 'number' ? Number(c.sea_surface_temperature.toFixed(1)) : null;
    if (waveHeightM === null && seaTempC === null) return null;
    return { waveHeightM, wavePeriodS, waveDir, seaTempC };
  } catch {
    return null;
  }
}

async function handleLiveFeed(feed: string, url: URL, res: ServerResponse, req?: IncomingMessage): Promise<void> {
  if (feed === 'earthquakes') {
    const hit = getCached('feed:earthquakes');
    if (hit) return sendJson(res, 200, hit);
    try {
      const r = await fetchWithTimeout(
        'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
        {},
        8000,
      );
      if (!r.ok) throw new Error(`USGS HTTP ${r.status}`);
      const data = await r.json();
      setCached('feed:earthquakes', data, 2 * 60 * 1000);
      return sendJson(res, 200, data);
    } catch (e) {
      return sendJson(res, 200, { type: 'FeatureCollection', features: [], error: (e as Error).message });
    }
  }

  if (feed === 'eonet') {
    const hit = getCached('feed:eonet');
    if (hit) return sendJson(res, 200, hit);
    try {
      const r = await fetchWithTimeout('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=35', {}, 9000);
      if (!r.ok) throw new Error(`NASA EONET HTTP ${r.status}`);
      const data = await r.json();
      setCached('feed:eonet', data, 5 * 60 * 1000);
      return sendJson(res, 200, data);
    } catch (e) {
      return sendJson(res, 200, { events: [], error: (e as Error).message });
    }
  }

  if (feed === 'satellites') {
    const hit = getCached('feed:satellites');
    if (hit) return sendJson(res, 200, hit);
    try {
      const [stationsRes, visualRes] = await Promise.all([
        fetchWithTimeout('https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle', {}, 7000).catch(
          () => null,
        ),
        fetchWithTimeout('https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=tle', {}, 7000).catch(
          () => null,
        ),
      ]);
      const parts: string[] = [];
      if (stationsRes && stationsRes.ok) {
        const txt = (await stationsRes.text()).trim();
        if (txt.includes('1 ') && txt.includes('2 ')) parts.push(txt);
      }
      if (visualRes && visualRes.ok) {
        const txt = (await visualRes.text()).trim();
        if (txt.includes('1 ') && txt.includes('2 ')) {
          // Limitar a primeros 24 satélites brillantes para rendimiento óptimo en 3D
          parts.push(txt.split(/\r?\n/).slice(0, 72).join('\n'));
        }
      }
      const payload =
        parts.length > 0
          ? { tle: parts.join('\n'), source: 'celestrak-live' }
          : { tle: FALLBACK_TLES, source: 'fallback-tle' };
      setCached('feed:satellites', payload, 30 * 60 * 1000);
      return sendJson(res, 200, payload);
    } catch {
      return sendJson(res, 200, { tle: FALLBACK_TLES, source: 'fallback-tle' });
    }
  }

  if (feed === 'flight-track') {
    const hex = String(url.searchParams.get('hex') ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^0-9a-f]/g, '');
    if (hex.length < 4 || hex.length > 8) {
      return sendJson(res, 400, { flight: null, error: 'Código ICAO hex inválido.' });
    }
    try {
      const r = await fetchWithTimeout(`https://api.adsb.lol/v2/hex/${hex}`, {}, 6500);
      if (r.ok) {
        const j = (await r.json()) as { ac?: Array<Record<string, unknown>> };
        const a = (j.ac ?? []).find((x) => typeof x.lat === 'number' && typeof x.lon === 'number');
        if (a) {
          return sendJson(res, 200, {
            flight: {
              hex: String(a.hex || hex),
              callsign: String(a.flight || a.r || hex).trim() || hex,
              lat: Number(a.lat),
              lon: Number(a.lon),
              alt_ft: Number(a.alt_baro === 'ground' ? 0 : (a.alt_baro ?? a.alt_geom ?? 0)) || 0,
              speed_kt: Math.round(Number(a.gs ?? 0)),
              heading: Number(a.track ?? a.true_heading ?? a.mag_heading ?? 0),
              aircraft_type: String(a.t || 'N/A'),
              registration: String(a.r || ''),
              squawk: a.squawk ? String(a.squawk) : undefined,
              source: 'adsb.lol-live',
            },
            seenSec: typeof a.seen_pos === 'number' ? Number(a.seen_pos) : 0,
            updatedAt: new Date().toISOString(),
          });
        }
      }
    } catch {}
    return sendJson(res, 200, { flight: null, updatedAt: new Date().toISOString() });
  }

  if (feed === 'flights') {
    const lat = Number(url.searchParams.get('lat') ?? '-34.6037');
    const lon = Number(url.searchParams.get('lon') ?? '-58.3816');
    const dist = Math.min(250, Math.max(40, Number(url.searchParams.get('dist') ?? '220')));
    const key = `feed:flights:${lat.toFixed(1)}:${lon.toFixed(1)}:${dist}`;
    const hit = getCached(key);
    if (hit) return sendJson(res, 200, hit);

    try {
      const r = await fetchWithTimeout(
        `https://api.adsb.lol/v2/lat/${lat.toFixed(3)}/lon/${lon.toFixed(3)}/dist/${dist}`,
        {},
        7000,
      );
      if (r.ok) {
        const data = (await r.json()) as { ac?: Array<Record<string, unknown>> };
        const flights = (data.ac ?? [])
          .filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number')
          .slice(0, 120)
          .map((a) => ({
            hex: String(a.hex ?? ''),
            callsign: String(a.flight ?? a.r ?? a.hex ?? 'N/A').trim(),
            lat: Number(a.lat),
            lon: Number(a.lon),
            alt_ft: typeof a.alt_baro === 'number' ? a.alt_baro : typeof a.alt_geom === 'number' ? a.alt_geom : 15000,
            speed_kt: typeof a.gs === 'number' ? Math.round(a.gs) : 0,
            heading: typeof a.track === 'number' ? a.track : 0,
            aircraft_type: String(a.t ?? 'AIR'),
            registration: String(a.r ?? ''),
            squawk: a.squawk ? String(a.squawk) : undefined,
            source: 'adsb.lol',
          }));
        const payload = { flights, source: 'adsb.lol', center: { lat, lon } };
        setCached(key, payload, 15 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {
      // Fall through to OpenSky backup
    }

    try {
      const dLat = 3.5;
      const dLon = 4.5;
      const r2 = await fetchWithTimeout(
        `https://opensky-network.org/api/states/all?lamin=${(lat - dLat).toFixed(2)}&lomin=${(lon - dLon).toFixed(2)}&lamax=${(lat + dLat).toFixed(2)}&lomax=${(lon + dLon).toFixed(2)}`,
        {},
        7000,
      );
      if (r2.ok) {
        const d2 = (await r2.json()) as { states?: unknown[][] };
        const flights = (d2.states ?? [])
          .filter((s) => typeof s[5] === 'number' && typeof s[6] === 'number')
          .slice(0, 100)
          .map((s) => ({
            hex: String(s[0] ?? ''),
            callsign: String(s[1] ?? s[0] ?? 'N/A').trim(),
            lon: Number(s[5]),
            lat: Number(s[6]),
            alt_ft: typeof s[7] === 'number' ? Math.round(Number(s[7]) * 3.28084) : 15000,
            speed_kt: typeof s[9] === 'number' ? Math.round(Number(s[9]) * 1.94384) : 0,
            heading: typeof s[10] === 'number' ? Number(s[10]) : 0,
            aircraft_type: String(s[2] ?? 'ADS-B'),
            registration: '',
            source: 'opensky',
          }));
        const payload = { flights, source: 'opensky', center: { lat, lon } };
        setCached(key, payload, 20 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {
      // Ignore
    }

    return sendJson(res, 200, { flights: [], source: 'unavailable', center: { lat, lon } });
  }

  if (feed === 'cables') {
    const hit = getCached('feed:cables');
    if (hit) return sendJson(res, 200, hit);
    try {
      const r = await fetchWithTimeout('https://www.submarinecablemap.com/api/v3/cable/cable-geo.json', {}, 12000);
      if (!r.ok) throw new Error(`TeleGeography HTTP ${r.status}`);
      const geo = (await r.json()) as {
        type: string;
        features?: Array<{
          type: string;
          properties: { id?: string; name?: string; color?: string };
          geometry: { type: string; coordinates: unknown };
        }>;
      };
      // Seleccionar un subconjunto representativo de 95 cables principales con vértices simplificados para 60 FPS en Cesium
      const features = (geo.features ?? []).slice(0, 95).map((f) => {
        const simplifyLine = (coords: number[][]) => {
          if (coords.length <= 24) return coords;
          const step = Math.ceil(coords.length / 24);
          return coords.filter((_, idx) => idx % step === 0 || idx === coords.length - 1);
        };
        if (f.geometry?.type === 'MultiLineString' && Array.isArray(f.geometry.coordinates)) {
          const lines = (f.geometry.coordinates as number[][][])
            .slice(0, 3)
            .map((line) => simplifyLine(line));
          return { ...f, geometry: { ...f.geometry, coordinates: lines } };
        }
        if (f.geometry?.type === 'LineString' && Array.isArray(f.geometry.coordinates)) {
          return { ...f, geometry: { ...f.geometry, coordinates: simplifyLine(f.geometry.coordinates as number[][]) } };
        }
        return f;
      });
      const payload = { type: 'FeatureCollection', source: 'telegeography-live', features };
      setCached('feed:cables', payload, 12 * 60 * 60 * 1000);
      return sendJson(res, 200, payload);
    } catch {
      setCached('feed:cables', FALLBACK_CABLES, 15 * 60 * 1000);
      return sendJson(res, 200, FALLBACK_CABLES);
    }
  }

  if (feed === 'threats') {
    const hit = getCached('feed:threats');
    if (hit) return sendJson(res, 200, hit);

    // Combinar 2 fuentes 100% reales y gratuitas sin API key:
    // 1. abuse.ch Feodo Tracker (C2 botnets activos)
    // 2. SANS ISC DShield (Top IPs atacantes globales de las últimas horas)
    const rawCandidates: Array<{
      id: string;
      ip: string;
      event_type: 'botnet_c2' | 'ssh_bruteforce' | 'port_scan';
      severity: 'high' | 'critical' | 'medium';
      dest_port: number;
      summary: string;
      created_at: string;
      countryHint?: string;
      targetLat: number;
      targetLon: number;
    }> = [];

    const [feodoRes, dshieldRes] = await Promise.all([
      fetchWithTimeout('https://feodotracker.abuse.ch/downloads/ipblocklist_recommended.json', {}, 7000).catch(
        () => null,
      ),
      fetchWithTimeout('https://isc.sans.edu/api/sources/attacks/10?json', {}, 7000).catch(() => null),
    ]);

    if (feodoRes && feodoRes.ok) {
      try {
        const list = (await feodoRes.json()) as Array<{
          ip_address?: string;
          port?: number;
          malware?: string;
          country?: string;
          last_online?: string;
        }>;
        if (Array.isArray(list)) {
          list.slice(0, 5).forEach((item, idx) => {
            if (!item.ip_address) return;
            rawCandidates.push({
              id: `feodo-${idx}-${item.ip_address}`,
              ip: item.ip_address,
              event_type: 'botnet_c2',
              severity: 'critical',
              dest_port: item.port ?? 443,
              summary: `abuse.ch Feodo C2 activo (${item.malware ?? 'Botnet'})`,
              created_at: item.last_online || new Date().toISOString(),
              countryHint: item.country,
              targetLat: -34.6037,
              targetLon: -58.3816,
            });
          });
        }
      } catch {
        // Ignore parse error
      }
    }

    if (dshieldRes && dshieldRes.ok) {
      try {
        const list = (await dshieldRes.json()) as Array<{
          ip?: string;
          attacks?: number;
          count?: number;
          lastseen?: string;
        }>;
        const targets = [
          { lat: -34.6037, lon: -58.3816 }, // Buenos Aires
          { lat: 40.7128, lon: -74.006 }, // New York
          { lat: 50.1109, lon: 8.6821 }, // Frankfurt
        ];
        if (Array.isArray(list)) {
          list.slice(0, 9).forEach((item, idx) => {
            if (!item.ip) return;
            const t = targets[idx % targets.length];
            const attacks = Number(item.attacks ?? 0);
            rawCandidates.push({
              id: `dshield-${idx}-${item.ip}`,
              ip: item.ip,
              event_type: attacks > 5000 ? 'ssh_bruteforce' : 'port_scan',
              severity: attacks > 5000 ? 'high' : 'medium',
              dest_port: attacks > 5000 ? 22 : 443,
              summary: `SANS DShield en vivo · ${attacks.toLocaleString('es-AR')} reportes (${Number(item.count ?? 0).toLocaleString('es-AR')} paq.)`,
              created_at: item.lastseen || new Date().toISOString(),
              targetLat: t.lat,
              targetLon: t.lon,
            });
          });
        }
      } catch {
        // Ignore parse error
      }
    }

    // Deduplicar IPs y geolocalizar las primeras 10 en paralelo
    const seen = new Set<string>();
    const unique = rawCandidates
      .filter((c) => {
        if (!isValidPublicIpv4(c.ip) || seen.has(c.ip)) return false;
        seen.add(c.ip);
        return true;
      })
      .slice(0, 10);

    if (unique.length > 0) {
      const enriched = await Promise.all(
        unique.map(async (item) => {
          try {
            const g = await fetchWithTimeout(`https://ipwho.is/${encodeURIComponent(item.ip)}`, {}, 5000);
            const geo = g.ok
              ? ((await g.json()) as {
                  success?: boolean;
                  latitude?: number;
                  longitude?: number;
                  city?: string;
                  country_code?: string;
                })
              : {};
            if (typeof geo.latitude !== 'number' || typeof geo.longitude !== 'number') return null;
            return {
              id: item.id,
              source_ip: item.ip,
              source_lat: geo.latitude,
              source_lon: geo.longitude,
              source_country: geo.country_code || item.countryHint || '??',
              source_city: geo.city || 'ASN Externo',
              target_lat: item.targetLat,
              target_lon: item.targetLon,
              event_type: item.event_type,
              severity: item.severity,
              dest_port: item.dest_port,
              protocol: 'TCP',
              payload_summary: item.summary,
              created_at: item.created_at,
              live_feed: true,
            };
          } catch {
            return null;
          }
        }),
      );
      const events = enriched.filter(Boolean);
      if (events.length > 0) {
        const payload = { events, source: 'abuse.ch+dshield-live' };
        setCached('feed:threats', payload, 15 * 60 * 1000);
        return sendJson(res, 200, payload);
      }
    }

    const fallbackPayload = {
      source: 'honeypot-demo',
      events: [
        {
          id: 'hp-demo-1',
          source_ip: '185.220.101.4',
          source_lat: 50.1109,
          source_lon: 8.6821,
          source_country: 'DE',
          source_city: 'Frankfurt',
          target_lat: -34.6037,
          target_lon: -58.3816,
          event_type: 'ssh_bruteforce',
          severity: 'high',
          dest_port: 2222,
          protocol: 'TCP',
          payload_summary: 'Demo Honeypot Cowrie · Fuerza bruta SSH (root/admin)',
          created_at: new Date().toISOString(),
          live_feed: false,
        },
      ],
    };
    setCached('feed:threats', fallbackPayload, 5 * 60 * 1000);
    return sendJson(res, 200, fallbackPayload);
  }

  if (feed === 'cameras') {
    const hit = getCached('feed:cameras');
    if (hit) return sendJson(res, 200, hit);

    const dirToHeading = (dir?: string): number => {
      const d = (dir || '').toLowerCase();
      if (d.includes('north') && d.includes('east')) return 45;
      if (d.includes('south') && d.includes('east')) return 135;
      if (d.includes('south') && d.includes('west')) return 225;
      if (d.includes('north') && d.includes('west')) return 315;
      if (d.includes('east')) return 90;
      if (d.includes('south')) return 180;
      if (d.includes('west')) return 270;
      return 0;
    };

    const [
      laRes,
      sfRes,
      sdRes,
      alertCaRes,
      wsdotRes,
      austinRes,
      fl511Res,
      nvRes,
      gaRes,
      calgaryRes,
      driveBcRes,
      tflRes,
      madridRes,
      spainRes,
      icelandRes,
      finlandRes,
      singaporeRes,
      hkRes,
    ] = await Promise.all([
      fetchWithTimeout('https://cwwp2.dot.ca.gov/data/d7/cctv/cctvStatusD07.json', {}, 8500).catch(() => null),
      fetchWithTimeout('https://cwwp2.dot.ca.gov/data/d4/cctv/cctvStatusD04.json', {}, 8500).catch(() => null),
      fetchWithTimeout('https://cwwp2.dot.ca.gov/data/d11/cctv/cctvStatusD11.json', {}, 8500).catch(() => null),
      fetchWithTimeout('https://cameras.alertcalifornia.org/public-camera-data/all_cameras-v3.json', {}, 9000).catch(
        () => null,
      ),
      fetchWithTimeout('https://data.wsdot.wa.gov/travelcenter/Cameras.json', {}, 8500).catch(() => null),
      fetchWithTimeout(
        'https://data.austintexas.gov/resource/b4k4-adkb.json?%24limit=14&camera_status=TURNED_ON',
        {},
        7000,
      ).catch(() => null),
      fetchWithTimeout('https://fl511.com/map/mapIcons/Cameras', { headers: { 'User-Agent': 'Ojo-F3nix/1.7' } }, 8500).catch(
        () => null,
      ),
      fetchWithTimeout(
        'https://www.nvroads.com/map/mapIcons/Cameras',
        { headers: { 'User-Agent': 'Ojo-F3nix/1.7' } },
        8000,
      ).catch(() => null),
      fetchWithTimeout('https://511ga.org/map/mapIcons/Cameras', { headers: { 'User-Agent': 'Ojo-F3nix/1.7' } }, 8000).catch(
        () => null,
      ),
      fetchWithTimeout('https://data.calgary.ca/resource/k7p9-kppz.json?%24limit=16', {}, 7500).catch(() => null),
      fetchWithTimeout('https://www.drivebc.ca/api/webcams/', {}, 8500).catch(() => null),
      fetchWithTimeout('https://api.tfl.gov.uk/Place/Type/JamCam', {}, 8500).catch(() => null),
      fetchWithTimeout('https://informo.madrid.es/informo/tmadrid/CCTV.kml', {}, 8500).catch(() => null),
      fetchWithTimeout(
        'https://nap.dgt.es/datex2/v3/dgt/DevicePublication/camaras_datex2_v36.xml',
        {},
        9500,
      ).catch(() => null),
      fetchWithTimeout('https://gagnaveita.vegagerdin.is/api/vefmyndavelar2014_1', {}, 8000).catch(() => null),
      fetchWithTimeout('https://tie.digitraffic.fi/api/weathercam/v1/stations', {}, 8500).catch(() => null),
      fetchWithTimeout('https://api.data.gov.sg/v1/transport/traffic-images', {}, 8500).catch(() => null),
      fetchWithTimeout(
        'https://static.data.gov.hk/td/traffic-snapshot-images/code/Traffic_Camera_Locations_En.xml',
        {},
        8500,
      ).catch(() => null),
    ]);

    const cameras: Array<Record<string, unknown>> = [];

    // Helper para muestrear espaciado a lo largo de toda la ciudad/país (evita que queden todas juntas en 1 cuadra)
    const sampleSpread = <T,>(arr: T[], maxCount: number): T[] => {
      if (arr.length <= maxCount) return arr;
      const step = arr.length / maxCount;
      const out: T[] = [];
      for (let i = 0; i < maxCount; i++) {
        out.push(arr[Math.floor(i * step)]);
      }
      return out;
    };

    // Helper Caltrans multi-distrito (Los Angeles D7, San Francisco D4, San Diego D11)
    type CaltransItem = {
      cctv?: {
        index?: string;
        inService?: string;
        location?: { locationName?: string; nearbyPlace?: string; latitude?: string; longitude?: string; direction?: string };
        imageData?: { streamingVideoURL?: string; static?: { currentImageURL?: string } };
      };
    };
    const parseCaltrans = async (
      resObj: Response | null,
      prefix: string,
      cityLabel: string,
      networkLabel: string,
      maxCams: number,
      probeHls: boolean,
    ) => {
      if (!resObj || !resObj.ok) return;
      try {
        const j = (await resObj.json()) as { data?: CaltransItem[] };
        const raw = (j.data ?? [])
          .map((x) => x.cctv)
          .filter(
            (c): c is NonNullable<typeof c> =>
              Boolean(
                c &&
                  c.inService === 'true' &&
                  (c.imageData?.streamingVideoURL?.includes('.m3u8') || c.imageData?.static?.currentImageURL),
              ),
          );
        let picked = sampleSpread(raw, probeHls ? maxCams + 8 : maxCams);
        if (probeHls) {
          const checked = await Promise.all(
            picked.map(async (c) => {
              const hlsUrl = c.imageData?.streamingVideoURL;
              if (hlsUrl && hlsUrl.includes('.m3u8')) {
                try {
                  const probe = await fetchWithTimeout(hlsUrl, { method: 'HEAD' }, 2200);
                  if (probe.ok && Boolean(probe.headers.get('access-control-allow-origin'))) return { c, useHls: true };
                } catch {}
              }
              return c.imageData?.static?.currentImageURL ? { c, useHls: false } : null;
            }),
          );
          checked
            .filter((x): x is { c: NonNullable<CaltransItem['cctv']>; useHls: boolean } => Boolean(x))
            .slice(0, maxCams)
            .forEach(({ c, useHls }, idx) => {
              const lat = Number(c.location?.latitude);
              const lon = Number(c.location?.longitude);
              if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
              const locName = c.location?.locationName || `Autopista #${idx + 1}`;
              const place = c.location?.nearbyPlace || cityLabel;
              cameras.push({
                id: `${prefix}-${c.index || idx}`,
                name: `${cityLabel.split(',')[0]} CCTV · ${locName}`,
                city: `${place}, CA`,
                country: 'EE. UU.',
                category: 'traffic',
                stream_type: useHls ? 'hls' : 'snapshot',
                stream_url: useHls ? c.imageData!.streamingVideoURL! : c.imageData!.static!.currentImageURL!,
                poster_url: c.imageData?.static?.currentImageURL || undefined,
                source_network: networkLabel,
                lat,
                lon,
                altitude_m: 22,
                heading_deg: dirToHeading(c.location?.direction),
                fov_deg: 62,
                range_m: 950,
                is_public: true,
                ai_enabled: useHls,
                description: useHls
                  ? `Cámara oficial en vivo (720p HLS con CORS) de ${networkLabel}. Compatible con IA Edge.`
                  : `Cámara vial oficial en vivo de ${networkLabel} (${place}).`,
              });
            });
          return;
        }
        picked.slice(0, maxCams).forEach((c, idx) => {
          const lat = Number(c.location?.latitude);
          const lon = Number(c.location?.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
          const imgUrl = c.imageData?.static?.currentImageURL;
          const hlsUrl = c.imageData?.streamingVideoURL;
          const useHls = Boolean(hlsUrl && hlsUrl.includes('.m3u8'));
          const locName = c.location?.locationName || `Autopista #${idx + 1}`;
          const place = c.location?.nearbyPlace || cityLabel;
          cameras.push({
            id: `${prefix}-${c.index || idx}`,
            name: `${cityLabel.split(',')[0]} CCTV · ${locName}`,
            city: `${place}, CA`,
            country: 'EE. UU.',
            category: 'traffic',
            stream_type: useHls ? 'hls' : 'snapshot',
            stream_url: useHls ? hlsUrl! : imgUrl!,
            poster_url: imgUrl || undefined,
            source_network: networkLabel,
            lat,
            lon,
            altitude_m: 22,
            heading_deg: dirToHeading(c.location?.direction),
            fov_deg: 62,
            range_m: 950,
            is_public: true,
            ai_enabled: useHls,
            description: `Cámara urbana y vial oficial en vivo de ${networkLabel} (${place}).`,
          });
        });
      } catch {
        // Ignore
      }
    };

    // 1. EE. UU. — Caltrans Los Angeles (D7), San Francisco Bay Area (D4) y San Diego (D11)
    await Promise.all([
      parseCaltrans(laRes, 'dot-la', 'Los Ángeles', 'Caltrans D7 (HLS 720p Oficial)', 12, true),
      parseCaltrans(sfRes, 'dot-sf', 'San Francisco', 'Caltrans D4 Bay Area (Oficial)', 12, false),
      parseCaltrans(sdRes, 'dot-sd', 'San Diego', 'Caltrans D11 San Diego (Oficial)', 10, false),
    ]);

    // 2. EE. UU. — AlertCalifornia: Cámaras PTZ de vigilancia de montaña e incendios con azimut y FOV reales
    if (alertCaRes && alertCaRes.ok) {
      try {
        const j = (await alertCaRes.json()) as {
          features?: Array<{
            geometry?: { coordinates?: [number, number, number?] };
            properties?: {
              id?: string;
              name?: string;
              stream_ids?: string[];
              az_current?: number;
              fov?: number;
              county?: string;
            };
          }>;
        };
        const validAlert = (j.features ?? []).filter(
          (f) => Array.isArray(f.geometry?.coordinates) && f.properties?.stream_ids?.[0],
        );
        sampleSpread(validAlert, 10).forEach((f, idx) => {
          const [lon, lat, alt] = f.geometry!.coordinates!;
          const rawSid = f.properties!.stream_ids![0];
          const cleanSid = rawSid.replace(/^axis-/i, '');
          const url = `https://cameras.alertcalifornia.org/public-camera-data/Axis-${cleanSid}/latest-frame.jpg`;
          cameras.push({
            id: `alertca-${f.properties?.id || idx}`,
            name: `AlertCA PTZ · ${f.properties?.name || `Lookout #${idx + 1}`}`,
            city: `${f.properties?.county || 'California'}, CA`,
            country: 'EE. UU.',
            category: 'nature',
            stream_type: 'snapshot',
            stream_url: url,
            source_network: 'AlertCalifornia (UC San Diego / CalFire)',
            lat: Number(lat),
            lon: Number(lon),
            altitude_m: Number(alt ?? 400),
            heading_deg: Math.round(Number(f.properties?.az_current ?? 150)) % 360,
            fov_deg: Math.round(Number(f.properties?.fov ?? 60)),
            range_m: 3500,
            is_public: true,
            ai_enabled: false,
            description: 'Cámara PTZ oficial de monitoreo de incendios y montañas con azimut y FOV en vivo.',
          });
        });
      } catch {
        // Ignore
      }
    }

    // 3. EE. UU. — Washington State WSDOT (Seattle / I-5 / Puentes)
    if (wsdotRes && wsdotRes.ok) {
      try {
        const j = (await wsdotRes.json()) as {
          features?: Array<{
            attributes?: { CameraID?: number; CameraTitle?: string; ImageURL?: string; Latitude?: number; Longitude?: number };
            geometry?: { x?: number; y?: number };
          }>;
        };
        const validWs = (j.features ?? []).filter(
          (f) => f.attributes?.ImageURL && Number.isFinite(f.geometry?.y) && Number.isFinite(f.geometry?.x),
        );
        sampleSpread(validWs, 12).forEach((f, idx) => {
          const lat = Number(f.attributes?.Latitude ?? f.geometry?.y);
          const lon = Number(f.attributes?.Longitude ?? f.geometry?.x);
          if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90) return;
          cameras.push({
            id: `wsdot-${f.attributes?.CameraID || idx}`,
            name: `Seattle WSDOT · ${f.attributes?.CameraTitle || `Cam #${idx + 1}`}`,
            city: 'Seattle, WA',
            country: 'EE. UU.',
            category: 'traffic',
            stream_type: 'snapshot',
            stream_url: f.attributes!.ImageURL!,
            source_network: 'WSDOT Traffic CCTV',
            lat,
            lon,
            altitude_m: 20,
            heading_deg: (idx * 60) % 360,
            fov_deg: 62,
            range_m: 850,
            is_public: true,
            ai_enabled: false,
            description: 'Cámara vial oficial del Departamento de Transporte de Washington (WSDOT).',
          });
        });
      } catch {
        // Ignore
      }
    }

    // 4. EE. UU. — Austin TX DOT
    if (austinRes && austinRes.ok) {
      try {
        const list = (await austinRes.json()) as Array<{
          camera_id?: string;
          location_name?: string;
          screenshot_address?: string;
          location?: { coordinates?: [number, number] };
        }>;
        (Array.isArray(list) ? list : [])
          .filter((c) => c.screenshot_address && Array.isArray(c.location?.coordinates))
          .slice(0, 10)
          .forEach((c, idx) => {
            const [lon, lat] = c.location!.coordinates!;
            cameras.push({
              id: `dot-atx-${c.camera_id || idx}`,
              name: `Austin CCTV · ${c.location_name || `Intersección #${idx + 1}`}`,
              city: 'Austin, TX',
              country: 'EE. UU.',
              category: 'traffic',
              stream_type: 'snapshot',
              stream_url: c.screenshot_address!,
              source_network: 'Austin Mobility DOT',
              lat: Number(lat),
              lon: Number(lon),
              altitude_m: 16,
              heading_deg: (idx * 90) % 360,
              fov_deg: 62,
              range_m: 700,
              is_public: true,
              ai_enabled: false,
              description: 'Cámara CCTV oficial de tránsito urbano de Austin DOT (actualización en vivo).',
            });
          });
      } catch {
        // Ignore
      }
    }

    // 4B. CANADÁ — Calgary Open Data Urban Traffic CCTV
    if (calgaryRes && calgaryRes.ok) {
      try {
        const list = (await calgaryRes.json()) as Array<{
          camera_url?: { url?: string; description?: string };
          quadrant?: string;
          camera_location?: string;
          point?: { coordinates?: [number, number] };
        }>;
        (Array.isArray(list) ? list : [])
          .filter((c) => c.camera_url?.url && Array.isArray(c.point?.coordinates))
          .slice(0, 12)
          .forEach((c, idx) => {
            const [lon, lat] = c.point!.coordinates!;
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
            cameras.push({
              id: `ca-calgary-${idx}`,
              name: `Calgary · ${c.camera_location || c.camera_url?.description || `Cam #${idx + 1}`}`,
              city: 'Calgary',
              country: 'Canadá',
              category: 'traffic',
              stream_type: 'snapshot',
              stream_url: c.camera_url!.url!,
              source_network: 'City of Calgary Traffic CCTV',
              lat: Number(lat),
              lon: Number(lon),
              altitude_m: 18,
              heading_deg: (idx * 50) % 360,
              fov_deg: 62,
              range_m: 800,
              is_public: true,
              ai_enabled: false,
              description: `Cámara urbana oficial de tránsito de Calgary (${c.quadrant || 'Centro'}).`,
            });
          });
      } catch {
        // Ignore
      }
    }

    // 5. REINO UNIDO — London TfL JamCams: Video MP4 oficial de calles de Londres
    if (tflRes && tflRes.ok) {
      try {
        const list = (await tflRes.json()) as Array<{
          id?: string;
          commonName?: string;
          lat?: number;
          lon?: number;
          additionalProperties?: Array<{ key?: string; value?: string }>;
        }>;
        const validTfl = (Array.isArray(list) ? list : []).filter((p) => {
          const avail = p.additionalProperties?.find((a) => a.key === 'available')?.value;
          const vid = p.additionalProperties?.find((a) => a.key === 'videoUrl')?.value;
          return avail !== 'false' && Boolean(vid) && typeof p.lat === 'number' && typeof p.lon === 'number';
        });
        sampleSpread(validTfl, 18).forEach((p, idx) => {
          const videoUrl = p.additionalProperties?.find((a) => a.key === 'videoUrl')?.value || '';
          const imageUrl = p.additionalProperties?.find((a) => a.key === 'imageUrl')?.value || '';
          cameras.push({
            id: `dot-tfl-${p.id || idx}`,
            name: `Londres JamCam · ${p.commonName || `Cam #${idx + 1}`}`,
            city: 'Londres',
            country: 'Reino Unido',
            category: 'traffic',
            stream_type: 'mp4',
            stream_url: videoUrl,
            poster_url: imageUrl || undefined,
            source_network: 'Transport for London (JamCam MP4)',
            lat: p.lat!,
            lon: p.lon!,
            altitude_m: 18,
            heading_deg: (idx * 65) % 360,
            fov_deg: 60,
            range_m: 750,
            is_public: true,
            ai_enabled: false,
            description: 'Cámara CCTV vial oficial de Transport for London (video MP4 en vivo).',
          });
        });
      } catch {
        // Ignore
      }
    }

    // 5B. ESPAÑA — Ayuntamiento de Madrid (Cámaras Urbanas del Centro y Avenidas)
    if (madridRes && madridRes.ok) {
      try {
        const kml = await madridRes.text();
        const placemarks = kml.split('<Placemark>').slice(1);
        const parsedMadrid: Array<{ num: string; name: string; img: string; lat: number; lon: number }> = [];
        for (const pm of placemarks) {
          const num = pm.match(/<Data name="Numero">\s*<Value>(.*?)<\/Value>/i)?.[1]?.trim() || '';
          const name = pm.match(/<Data name="Nombre">\s*<Value>(.*?)<\/Value>/i)?.[1]?.trim() || '';
          const img = pm.match(/https:\/\/informo\.madrid\.es\/cameras\/Camara\d+\.jpg/i)?.[0] || '';
          const coordM = pm.match(/<coordinates>\s*([\d.-]+),([\d.-]+)/);
          if (!img || !coordM) continue;
          const lon = Number(coordM[1]);
          const lat = Number(coordM[2]);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          parsedMadrid.push({ num: num || String(parsedMadrid.length + 1), name: name || `Cámara ${num}`, img, lat, lon });
        }
        sampleSpread(parsedMadrid, 18).forEach((m, idx) => {
          cameras.push({
            id: `es-madrid-${m.num}`,
            name: `Madrid Centro · ${m.name}`,
            city: 'Madrid',
            country: 'España',
            category: 'traffic',
            stream_type: 'snapshot',
            stream_url: m.img,
            source_network: 'Ayuntamiento de Madrid (CCTV Urbano)',
            lat: m.lat,
            lon: m.lon,
            altitude_m: 18,
            heading_deg: (idx * 45) % 360,
            fov_deg: 62,
            range_m: 700,
            is_public: true,
            ai_enabled: false,
            description: `Cámara urbana oficial en vivo del Ayuntamiento de Madrid (${m.name}).`,
          });
        });
      } catch {
        // Ignore
      }
    }

    // 6. ESPAÑA — DGT Tráfico Nacional (repartidas por provincias: Barcelona, Valencia, Sevilla, Málaga, Bilbao, etc.)
    if (spainRes && spainRes.ok) {
      try {
        const xml = await spainRes.text();
        const blocks = xml.split('<ns2:device ').slice(1);
        const byProvCount = new Map<string, number>();
        let added = 0;
        for (const block of blocks) {
          if (added >= 18) break;
          const urlMatch = block.match(/<fse:deviceUrl>(https:\/\/etraffic\.dgt\.es\/camarasEtraffic\/\d+\.jpg)<\/fse:deviceUrl>/);
          const latMatch = block.match(/<loc:latitude>([\d.-]+)<\/loc:latitude>/);
          const lonMatch = block.match(/<loc:longitude>([\d.-]+)<\/loc:longitude>/);
          if (!urlMatch || !latMatch || !lonMatch) continue;
          const lat = Number(latMatch[1]);
          const lon = Number(lonMatch[1]);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          const roadMatch = block.match(/<loc:roadName>(.*?)<\/loc:roadName>/);
          const provMatch = block.match(/<lse:province>(.*?)<\/lse:province>/);
          const kmMatch = block.match(/<lse:kilometerPoint>(.*?)<\/lse:kilometerPoint>/);
          const prov = provMatch?.[1] || 'España';
          const prevC = byProvCount.get(prov) ?? 0;
          if (prevC >= 2) continue;
          byProvCount.set(prov, prevC + 1);
          const road = roadMatch?.[1] ? `${roadMatch[1]} km ${kmMatch?.[1] || ''}`.trim() : `DGT #${added + 1}`;
          cameras.push({
            id: `dgt-es-${added}-${lat.toFixed(2)}`,
            name: `España DGT · ${road} (${prov})`,
            city: prov,
            country: 'España',
            category: 'traffic',
            stream_type: 'snapshot',
            stream_url: urlMatch[1],
            source_network: 'DGT Tráfico España (CCTV Oficial)',
            lat,
            lon,
            altitude_m: 20,
            heading_deg: (added * 55) % 360,
            fov_deg: 62,
            range_m: 900,
            is_public: true,
            ai_enabled: false,
            description: `Cámara oficial de la Dirección General de Tráfico de España (${prov}).`,
          });
          added++;
        }
      } catch {
        // Ignore
      }
    }

    // 7. FINLANDIA — Digitraffic Road Weather Cams (Helsinki, Tampere, Turku, Oulu, Laponia)
    if (finlandRes && finlandRes.ok) {
      try {
        const j = (await finlandRes.json()) as {
          features?: Array<{
            id?: string;
            geometry?: { coordinates?: [number, number] };
            properties?: { id?: string; name?: string };
          }>;
        };
        const validFi = (j.features ?? []).filter((f) => (f.id || f.properties?.id) && Array.isArray(f.geometry?.coordinates));
        sampleSpread(validFi, 14).forEach((f, idx) => {
          const stId = f.id || f.properties!.id!;
          const [lon, lat] = f.geometry!.coordinates!;
          const cleanName = (f.properties?.name || stId).replace(/_/g, ' ');
          cameras.push({
            id: `fi-road-${stId}`,
            name: `Finlandia CCTV · ${cleanName}`,
            city: lat < 60.5 ? 'Helsinki' : lat < 62 ? 'Tampere / Turku' : lat < 65.5 ? 'Oulu' : 'Laponia',
            country: 'Finlandia',
            category: 'traffic',
            stream_type: 'snapshot',
            stream_url: `https://weathercam.digitraffic.fi/${stId}01.jpg`,
            source_network: 'Fintraffic Digitraffic CCTV',
            lat: Number(lat),
            lon: Number(lon),
            altitude_m: 18,
            heading_deg: (idx * 70) % 360,
            fov_deg: 65,
            range_m: 1100,
            is_public: true,
            ai_enabled: false,
            description: 'Cámara vial oficial en tiempo real de Fintraffic (Finlandia).',
          });
        });
      } catch {
        // Ignore
      }
    }

    // 8. SINGAPUR — LTA Expressway CCTV (Full HD 1920x1080 en vivo)
    if (singaporeRes && singaporeRes.ok) {
      try {
        const j = (await singaporeRes.json()) as {
          items?: Array<{
            cameras?: Array<{
              camera_id?: string;
              image?: string;
              location?: { latitude?: number; longitude?: number };
            }>;
          }>;
        };
        const validSg = (j.items?.[0]?.cameras ?? []).filter(
          (c) => c.image && typeof c.location?.latitude === 'number' && typeof c.location?.longitude === 'number',
        );
        sampleSpread(validSg, 14).forEach((c, idx) => {
          cameras.push({
            id: `sg-lta-${c.camera_id || idx}`,
            name: `Singapur LTA · Expressway #${c.camera_id || idx + 1}`,
            city: 'Singapur',
            country: 'Singapur',
            category: 'traffic',
            stream_type: 'snapshot',
            stream_url: c.image!,
            source_network: 'Singapore LTA (1080p Oficial)',
            lat: c.location!.latitude!,
            lon: c.location!.longitude!,
            altitude_m: 22,
            heading_deg: (idx * 60) % 360,
            fov_deg: 64,
            range_m: 850,
            is_public: true,
            ai_enabled: false,
            description: 'Cámara Full HD (1920x1080) oficial de autopistas de Singapur (Land Transport Authority).',
          });
        });
      } catch {
        // Ignore
      }
    }

    // 9. HONG KONG — Transport Department Street & Harbour CCTV (repartidas por regiones)
    if (hkRes && hkRes.ok) {
      try {
        const xml = await hkRes.text();
        const blocks = xml.split('<image>').slice(1);
        const parsedHk: Array<{ key: string; desc: string; reg: string; lat: number; lon: number; url: string }> = [];
        for (const block of blocks) {
          const keyM = block.match(/<key>(.*?)<\/key>/);
          const descM = block.match(/<description>(.*?)<\/description>/);
          const regM = block.match(/<region>(.*?)<\/region>/);
          const latM = block.match(/<latitude>([\d.-]+)<\/latitude>/);
          const lonM = block.match(/<longitude>([\d.-]+)<\/longitude>/);
          const urlM = block.match(/<url>(https?:\/\/.*?)<\/url>/);
          if (!urlM || !latM || !lonM) continue;
          const lat = Number(latM[1]);
          const lon = Number(lonM[1]);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          parsedHk.push({
            key: keyM?.[1] || String(parsedHk.length + 1),
            desc: descM?.[1]?.replace(/\s*\[.*?\]\s*$/, '') || `Cam ${keyM?.[1] || ''}`,
            reg: regM?.[1] || 'Hong Kong',
            lat,
            lon,
            url: urlM[1],
          });
        }
        sampleSpread(parsedHk, 16).forEach((hk, idx) => {
          cameras.push({
            id: `hk-td-${hk.key}`,
            name: `Hong Kong · ${hk.desc}`,
            city: hk.reg,
            country: 'Hong Kong',
            category: 'traffic',
            stream_type: 'snapshot',
            stream_url: hk.url,
            source_network: 'Hong Kong Transport Dept CCTV',
            lat: hk.lat,
            lon: hk.lon,
            altitude_m: 20,
            heading_deg: (idx * 45) % 360,
            fov_deg: 62,
            range_m: 750,
            is_public: true,
            ai_enabled: false,
            description: `Cámara vial oficial en vivo de Hong Kong (${hk.reg}).`,
          });
        });
      } catch {
        // Ignore
      }
    }

    // 10. EE. UU. — Florida (Miami/Orlando/Tampa), Nevada (Las Vegas) y Georgia (Atlanta) — 511 Oficiales
    const parse511Cams = async (
      resObj: Response | null,
      prefix: string,
      baseUrl: string,
      cityLabel: string,
      networkLabel: string,
      maxCams: number,
    ) => {
      if (!resObj || !resObj.ok) return;
      try {
        const j = (await resObj.json()) as {
          item2?: Array<{ itemId?: string; location?: [number, number]; title?: string }>;
        };
        const valid = (j.item2 ?? []).filter(
          (x) =>
            x.itemId &&
            Array.isArray(x.location) &&
            Number.isFinite(Number(x.location[0])) &&
            Number.isFinite(Number(x.location[1])),
        );
        sampleSpread(valid, maxCams).forEach((x, idx) => {
          const lat = Number(x.location![0]);
          const lon = Number(x.location![1]);
          cameras.push({
            id: `${prefix}-${x.itemId}`,
            name: `${cityLabel} CCTV · ${x.title?.trim() || `Cam #${x.itemId}`}`,
            city: cityLabel,
            country: 'EE. UU.',
            category: 'traffic',
            stream_type: 'snapshot',
            stream_url: `${baseUrl}/map/Cctv/${x.itemId}`,
            source_network: networkLabel,
            lat,
            lon,
            altitude_m: 18,
            heading_deg: (idx * 55) % 360,
            fov_deg: 62,
            range_m: 850,
            is_public: true,
            ai_enabled: false,
            description: `Cámara vial oficial en vivo de ${networkLabel} (${cityLabel}).`,
          });
        });
      } catch {
        // Ignore
      }
    };

    await Promise.all([
      parse511Cams(fl511Res, 'us-fl', 'https://fl511.com', 'Miami / Florida', 'Florida FL511 DOT', 14),
      parse511Cams(nvRes, 'us-nv', 'https://www.nvroads.com', 'Las Vegas / Nevada', 'Nevada DOT 511', 10),
      parse511Cams(gaRes, 'us-ga', 'https://511ga.org', 'Atlanta / Georgia', 'Georgia 511GA DOT', 10),
    ]);

    // 11. CANADÁ — Vancouver & British Columbia (DriveBC Oficial)
    if (driveBcRes && driveBcRes.ok) {
      try {
        const list = (await driveBcRes.json()) as Array<{
          id?: number;
          name?: string;
          caption?: string;
          region_name?: string;
          is_on?: boolean;
          location?: { coordinates?: [number, number] };
          links?: { imageDisplay?: string };
        }>;
        const validBc = (Array.isArray(list) ? list : []).filter(
          (c) => c.is_on !== false && c.links?.imageDisplay && Array.isArray(c.location?.coordinates),
        );
        sampleSpread(validBc, 14).forEach((c, idx) => {
          const [lon, lat] = c.location!.coordinates!;
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
          const relImg = c.links!.imageDisplay!;
          const imgUrl = relImg.startsWith('http') ? relImg : `https://www.drivebc.ca${relImg.split('?')[0]}`;
          cameras.push({
            id: `ca-bc-${c.id || idx}`,
            name: `Vancouver BC · ${c.name || `Cam #${idx + 1}`}`,
            city: c.region_name || 'Vancouver, BC',
            country: 'Canadá',
            category: 'traffic',
            stream_type: 'snapshot',
            stream_url: imgUrl,
            source_network: 'DriveBC (Gobierno de Canadá)',
            lat: Number(lat),
            lon: Number(lon),
            altitude_m: 24,
            heading_deg: (idx * 50) % 360,
            fov_deg: 64,
            range_m: 1100,
            is_public: true,
            ai_enabled: false,
            description: c.caption || `Cámara oficial en vivo de Columbia Británica (${c.region_name || 'Vancouver'}).`,
          });
        });
      } catch {
        // Ignore
      }
    }

    // 12. ISLANDIA — Vegagerðin (Reikiavik, Volcanes, Glaciares y Rutas Árticas)
    if (icelandRes && icelandRes.ok) {
      try {
        const list = (await icelandRes.json()) as Array<{
          Maelist_nr?: number;
          Myndavel?: string;
          Skyring?: string;
          Slod?: string;
          Breidd?: number;
          Lengd?: number;
        }>;
        const validIs = (Array.isArray(list) ? list : []).filter(
          (c) => c.Slod && typeof c.Breidd === 'number' && typeof c.Lengd === 'number',
        );
        sampleSpread(validIs, 12).forEach((c, idx) => {
          cameras.push({
            id: `is-veg-${c.Maelist_nr || idx}`,
            name: `Islandia · ${c.Myndavel || `Cámara #${idx + 1}`}`,
            city: c.Myndavel || 'Reikiavik',
            country: 'Islandia',
            category: 'nature',
            stream_type: 'snapshot',
            stream_url: c.Slod!,
            source_network: 'Vegagerðin Islandia (Oficial)',
            lat: c.Breidd!,
            lon: c.Lengd!,
            altitude_m: 35,
            heading_deg: (idx * 65) % 360,
            fov_deg: 68,
            range_m: 1600,
            is_public: true,
            ai_enabled: false,
            description: c.Skyring || 'Cámara oficial en tiempo real de rutas y paisajes de Islandia.',
          });
        });
      } catch {
        // Ignore
      }
    }

    // 13. RED MUNDIAL WINDY WEBCAMS v3 (Argentina, LatAm, Europa, Japón, Australia, Dubái, Sudáfrica)
    // Usa la variable secreta del servidor WINDY_WEBCAMS_API_KEY (nunca expuesta al navegador ni a GitHub)
    const serverWindyKey = getServerWindyKey();
    if (serverWindyKey) {
      const windyBatches: Array<{ countries: string; limit: number }> = [
        { countries: 'AR,UY', limit: 16 },
        { countries: 'BR,CL,MX,CO,PE', limit: 22 },
        { countries: 'FR,IT,NL,PT', limit: 20 },
        { countries: 'CH,DE,AT', limit: 16 },
        { countries: 'JP,AU,NZ,KR,AE,ZA', limit: 22 },
      ];
      const windyResults = await Promise.all(
        windyBatches.map(async (b) => {
          try {
            const wr = await fetchWithTimeout(
              `https://api.windy.com/webcams/api/v3/webcams?countries=${b.countries}&limit=${b.limit}&include=location,images,player&lang=es`,
              { headers: { 'x-windy-api-key': serverWindyKey } },
              7000,
            );
            if (!wr.ok) return [];
            const wj = (await wr.json()) as {
              webcams?: Array<{
                webcamId?: number;
                title?: string;
                status?: string;
                location?: { city?: string; country?: string; latitude?: number; longitude?: number };
                images?: { current?: { preview?: string } };
                player?: { live?: string; day?: string };
              }>;
            };
            return wj.webcams ?? [];
          } catch {
            return [];
          }
        }),
      );
      const seenWindy = new Set<number>();
      windyResults.flat().forEach((w, idx) => {
        if (!w || w.status === 'inactive') return;
        const idNum = w.webcamId || idx;
        if (seenWindy.has(idNum)) return;
        seenWindy.add(idNum);
        const lat = w.location?.latitude;
        const lon = w.location?.longitude;
        if (typeof lat !== 'number' || typeof lon !== 'number') return;
        const liveEmbed = w.player?.live || w.player?.day;
        const preview = w.images?.current?.preview;
        if (!liveEmbed && !preview) return;
        const city = w.location?.city || 'Ciudad';
        const country = translateCountryFragment(w.location?.country || 'Mundo');
        cameras.push({
          id: `windy-g-${idNum}`,
          name: `${city} · ${w.title || 'Webcam en vivo'}`,
          city,
          country,
          category: 'public',
          stream_type: liveEmbed ? 'iframe' : 'snapshot',
          stream_url: liveEmbed || preview!,
          poster_url: preview,
          source_network: 'Windy Webcams Global (En Vivo)',
          lat,
          lon,
          altitude_m: 30,
          heading_deg: (idx * 55) % 360,
          fov_deg: 68,
          range_m: 1200,
          is_public: true,
          ai_enabled: false,
          description: `Cámara urbana/paisaje en vivo de ${city}, ${country} (Windy Webcams v3).`,
        });
      });
    }

    const payload = { cameras, source: 'global-gov-windy-cctv-live', windyServerReady: Boolean(serverWindyKey) };
    setCached('feed:cameras', payload, 8 * 60 * 1000);
    return sendJson(res, 200, payload);
  }

  if (feed === 'military') {
    const hit = getCached('feed:military');
    if (hit) return sendJson(res, 200, hit);
    try {
      const r = await fetchWithTimeout('https://api.adsb.lol/v2/mil', {}, 8000);
      if (r.ok) {
        const data = (await r.json()) as { ac?: Array<Record<string, unknown>> };
        const flights = (data.ac ?? [])
          .filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number')
          .slice(0, 140)
          .map((a) => ({
            hex: String(a.hex ?? ''),
            callsign: String(a.flight ?? a.r ?? a.hex ?? 'MIL').trim(),
            lat: Number(a.lat),
            lon: Number(a.lon),
            alt_ft:
              typeof a.alt_baro === 'number' ? a.alt_baro : typeof a.alt_geom === 'number' ? a.alt_geom : 22000,
            speed_kt: typeof a.gs === 'number' ? Math.round(a.gs) : 0,
            heading: typeof a.track === 'number' ? a.track : 0,
            aircraft_type: String(a.t ?? 'MIL'),
            registration: String(a.r ?? ''),
            squawk: a.squawk ? String(a.squawk) : undefined,
            source: 'adsb.lol/mil',
            isMilitary: true,
          }));
        const payload = { flights, source: 'adsb.lol-mil' };
        setCached('feed:military', payload, 25 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {
      // Ignore
    }
    return sendJson(res, 200, { flights: [], source: 'unavailable' });
  }

  if (feed === 'radar') {
    const hit = getCached('feed:radar:v2');
    if (hit) return sendJson(res, 200, hit);
    let rainViewerUrl: string | null = null;
    let radarTime = Math.floor(Date.now() / 1000);
    try {
      const r = await fetchWithTimeout('https://api.rainviewer.com/public/weather-maps.json', {}, 6000);
      if (r.ok) {
        const j = (await r.json()) as {
          host?: string;
          radar?: { past?: Array<{ path?: string; time?: number }> };
        };
        const latest = j.radar?.past?.slice(-1)?.[0];
        if (j.host && latest?.path) {
          rainViewerUrl = `${j.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`;
          radarTime = latest.time ?? radarTime;
        }
      }
    } catch {
      // Ignore
    }
    // NASA GIBS IMERG cubre 100% del planeta (incluyendo toda Argentina y Sudamérica) sin API key
    const payload = {
      tileUrl: rainViewerUrl,
      globalPrecipUrl:
        'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png',
      time: radarTime,
    };
    setCached('feed:radar:v2', payload, 5 * 60 * 1000);
    return sendJson(res, 200, payload);
  }

  if (feed === 'weather') {
    const wmoToSpanish = (code: number): { label: string; emoji: string } => {
      if (code === 0) return { label: 'Despejado', emoji: '☀️' };
      if (code === 1) return { label: 'Mayormente despejado', emoji: '🌤️' };
      if (code === 2) return { label: 'Parcialmente nublado', emoji: '⛅' };
      if (code === 3) return { label: 'Nublado', emoji: '☁️' };
      if (code === 45 || code === 48) return { label: 'Niebla / Neblina', emoji: '🌫️' };
      if (code >= 51 && code <= 57) return { label: 'Llovizna', emoji: '🌦️' };
      if (code >= 61 && code <= 67) return { label: 'Lluvia', emoji: '🌧️' };
      if (code >= 71 && code <= 77) return { label: 'Nieve', emoji: '❄️' };
      if (code >= 80 && code <= 82) return { label: 'Chaparrones', emoji: '🌧️' };
      if (code >= 85 && code <= 86) return { label: 'Chubascos de nieve', emoji: '❄️' };
      if (code >= 95) return { label: 'Tormenta eléctrica', emoji: '⛈️' };
      return { label: 'Variable', emoji: '⛅' };
    };
    const degToDir = (deg: number): string => {
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
      return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
    };

    // Modo punto exacto (?lat=...&lon=...) para clima en vivo de cualquier lugar donde mires
    const qLat = url.searchParams.get('lat');
    const qLon = url.searchParams.get('lon');
    if (qLat && qLon) {
      const lat = Number(qLat);
      const lon = Number(qLon);
      const pKey = `feed:weather:pt:${lat.toFixed(1)}:${lon.toFixed(1)}`;
      const pHit = getCached(pKey);
      if (pHit) return sendJson(res, 200, pHit);
      try {
        const [r, aqRes, marine] = await Promise.all([
          fetchWithTimeout(
            `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure&hourly=temperature_2m,precipitation_probability,weather_code&forecast_hours=24&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,uv_index_max,sunrise,sunset&forecast_days=7&timezone=auto`,
            {},
            7000,
          ),
          fetchWithTimeout(
            `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=european_aqi,pm2_5,uv_index`,
            {},
            4500,
          ).catch(() => null),
          fetchMarineAtPoint(lat, lon),
        ]);
        if (r.ok) {
          const j = (await r.json()) as {
            timezone?: string;
            utc_offset_seconds?: number;
            current?: Record<string, number | string>;
            hourly?: {
              time?: string[];
              temperature_2m?: number[];
              precipitation_probability?: number[];
              weather_code?: number[];
            };
            daily?: {
              time?: string[];
              weather_code?: number[];
              temperature_2m_max?: number[];
              temperature_2m_min?: number[];
              precipitation_sum?: number[];
              precipitation_probability_max?: number[];
              wind_speed_10m_max?: number[];
              uv_index_max?: number[];
              sunrise?: string[];
              sunset?: string[];
            };
          };
          const aqJson = aqRes && aqRes.ok ? ((await aqRes.json()) as { current?: Record<string, number> }) : null;
          const aqi = typeof aqJson?.current?.european_aqi === 'number' ? Math.round(aqJson.current.european_aqi) : null;
          const pm25 = typeof aqJson?.current?.pm2_5 === 'number' ? Number(aqJson.current.pm2_5.toFixed(1)) : null;
          const uvIndex =
            typeof aqJson?.current?.uv_index === 'number'
              ? Number(aqJson.current.uv_index.toFixed(1))
              : typeof j.daily?.uv_index_max?.[0] === 'number'
                ? Number(j.daily.uv_index_max[0].toFixed(1))
                : null;
          const uvLabelEs =
            uvIndex === null
              ? null
              : uvIndex < 3
                ? 'Bajo'
                : uvIndex < 6
                  ? 'Moderado'
                  : uvIndex < 8
                    ? 'Alto'
                    : uvIndex < 11
                      ? 'Muy alto'
                      : 'Extremo';
          const aqiLabelEs =
            aqi === null
              ? null
              : aqi <= 20
                ? 'Excelente'
                : aqi <= 40
                  ? 'Buena'
                  : aqi <= 60
                    ? 'Moderada'
                    : aqi <= 80
                      ? 'Mala'
                      : 'Muy mala';
          const c = j.current ?? {};
          const code = Number(c.weather_code ?? 0);
          const { label, emoji } = wmoToSpanish(code);

          const hTimes = j.hourly?.time ?? [];
          const hTemps = j.hourly?.temperature_2m ?? [];
          const hProbs = j.hourly?.precipitation_probability ?? [];
          const hCodes = j.hourly?.weather_code ?? [];
          const hourlyForecast = hTimes.slice(0, 24).map((t, idx) => ({
            hour: String(t).slice(11, 16),
            tempC: Math.round(Number(hTemps[idx] ?? 0)),
            rainProb: Math.round(Number(hProbs[idx] ?? 0)),
            emoji: wmoToSpanish(Number(hCodes[idx] ?? 0)).emoji,
          }));
          const rainyHours = hourlyForecast.filter((pt) => pt.rainProb >= 40);
          const rainPeak = rainyHours.reduce<{ hour: string; rainProb: number } | null>(
            (best, pt) => (!best || pt.rainProb > best.rainProb ? { hour: pt.hour, rainProb: pt.rainProb } : best),
            null,
          );
          const rainAlertEs = rainPeak
            ? rainyHours.length >= 2
              ? `☔ Lluvia probable (${rainPeak.rainProb}%) entre las ${rainyHours[0].hour} y ${rainyHours[rainyHours.length - 1].hour}`
              : `☔ Probabilidad de lluvia ${rainPeak.rainProb}% cerca de las ${rainPeak.hour}`
            : '☀️ Sin lluvias importantes en las próximas 24 hs';

          const DAY_NAMES_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
          const dTimes = j.daily?.time ?? [];
          const dailyForecast = dTimes.slice(0, 7).map((dateStr, idx) => {
            const dCode = Number(j.daily?.weather_code?.[idx] ?? 0);
            const dWmo = wmoToSpanish(dCode);
            let dayLabelEs = idx === 0 ? 'Hoy' : idx === 1 ? 'Mañana' : dateStr;
            if (idx >= 2) {
              const dt = new Date(`${dateStr}T12:00:00Z`);
              if (!Number.isNaN(dt.getTime())) {
                dayLabelEs = `${DAY_NAMES_ES[dt.getUTCDay()]} ${String(dt.getUTCDate()).padStart(2, '0')}`;
              }
            }
            return {
              date: dateStr,
              dayLabelEs,
              weatherCode: dCode,
              conditionEs: dWmo.label,
              emoji: dWmo.emoji,
              tempMinC: Math.round(Number(j.daily?.temperature_2m_min?.[idx] ?? 0)),
              tempMaxC: Math.round(Number(j.daily?.temperature_2m_max?.[idx] ?? 0)),
              rainProbMax: Math.round(Number(j.daily?.precipitation_probability_max?.[idx] ?? 0)),
              precipitationMm: Number(Number(j.daily?.precipitation_sum?.[idx] ?? 0).toFixed(1)),
              windMaxKmh: Math.round(Number(j.daily?.wind_speed_10m_max?.[idx] ?? 0)),
              uvMax:
                typeof j.daily?.uv_index_max?.[idx] === 'number'
                  ? Number(j.daily.uv_index_max[idx].toFixed(1))
                  : null,
              sunrise: j.daily?.sunrise?.[idx]?.slice(11, 16) || null,
              sunset: j.daily?.sunset?.[idx]?.slice(11, 16) || null,
            };
          });

          const station = {
            id: `wx-pt-${lat.toFixed(2)}-${lon.toFixed(2)}`,
            city: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
            country: 'Punto en mapa',
            lat,
            lon,
            tempC: Number(c.temperature_2m ?? 0),
            feelsLikeC: Number(c.apparent_temperature ?? c.temperature_2m ?? 0),
            humidity: Math.round(Number(c.relative_humidity_2m ?? 0)),
            cloudCover: Math.round(Number(c.cloud_cover ?? 0)),
            precipitationMm: Number(c.precipitation ?? 0),
            windKmh: Math.round(Number(c.wind_speed_10m ?? 0)),
            windGustKmh: typeof c.wind_gusts_10m === 'number' ? Math.round(Number(c.wind_gusts_10m)) : null,
            windDir: degToDir(Number(c.wind_direction_10m ?? 0)),
            pressureHpa: Math.round(Number(c.surface_pressure ?? 1013)),
            weatherCode: code,
            conditionEs: label,
            emoji,
            updatedAt: String(c.time ?? new Date().toISOString()),
            aqi,
            pm25,
            uvIndex,
            uvLabelEs,
            aqiLabelEs,
            timezone: j.timezone || null,
            utcOffsetSeconds: typeof j.utc_offset_seconds === 'number' ? j.utc_offset_seconds : null,
            sunrise: j.daily?.sunrise?.[0]?.slice(11, 16) || null,
            sunset: j.daily?.sunset?.[0]?.slice(11, 16) || null,
            marine,
            hourlyForecast,
            dailyForecast,
            rainAlertEs,
          };
          setCached(pKey, { station }, 5 * 60 * 1000);
          return sendJson(res, 200, { station });
        }
      } catch {
        // Ignore
      }
      return sendJson(res, 200, { station: null });
    }

    // Modo red mundial: 28 ciudades en Argentina, Latinoamérica, América, Europa, África, Asia y Oceanía en 1 llamada batch
    const hit = getCached('feed:weather:world');
    if (hit) return sendJson(res, 200, hit);

    const WORLD_CITIES = [
      { city: 'Buenos Aires', country: 'Argentina', lat: -34.6037, lon: -58.3816 },
      { city: 'Córdoba', country: 'Argentina', lat: -31.4201, lon: -64.1888 },
      { city: 'Rosario', country: 'Argentina', lat: -32.9468, lon: -60.6393 },
      { city: 'Mendoza', country: 'Argentina', lat: -32.8895, lon: -68.8458 },
      { city: 'Mar del Plata', country: 'Argentina', lat: -38.0055, lon: -57.5426 },
      { city: 'Bariloche', country: 'Argentina', lat: -41.1335, lon: -71.3103 },
      { city: 'Ushuaia', country: 'Argentina', lat: -54.8019, lon: -68.303 },
      { city: 'Montevideo', country: 'Uruguay', lat: -34.9011, lon: -56.1645 },
      { city: 'Santiago', country: 'Chile', lat: -33.4489, lon: -70.6693 },
      { city: 'São Paulo', country: 'Brasil', lat: -23.5505, lon: -46.6333 },
      { city: 'Río de Janeiro', country: 'Brasil', lat: -22.9068, lon: -43.1729 },
      { city: 'Lima', country: 'Perú', lat: -12.0464, lon: -77.0428 },
      { city: 'Bogotá', country: 'Colombia', lat: 4.711, lon: -74.0721 },
      { city: 'Caracas', country: 'Venezuela', lat: 10.4806, lon: -66.9036 },
      { city: 'Ciudad de México', country: 'México', lat: 19.4326, lon: -99.1332 },
      { city: 'Nueva York', country: 'EE. UU.', lat: 40.7128, lon: -74.006 },
      { city: 'Miami', country: 'EE. UU.', lat: 25.7617, lon: -80.1918 },
      { city: 'Los Ángeles', country: 'EE. UU.', lat: 34.0522, lon: -118.2437 },
      { city: 'Madrid', country: 'España', lat: 40.4168, lon: -3.7038 },
      { city: 'Londres', country: 'Reino Unido', lat: 51.5074, lon: -0.1278 },
      { city: 'París', country: 'Francia', lat: 48.8566, lon: 2.3522 },
      { city: 'Berlín', country: 'Alemania', lat: 52.52, lon: 13.405 },
      { city: 'Roma', country: 'Italia', lat: 41.9028, lon: 12.4964 },
      { city: 'Moscú', country: 'Rusia', lat: 55.7558, lon: 37.6173 },
      { city: 'El Cairo', country: 'Egipto', lat: 30.0444, lon: 31.2357 },
      { city: 'Dubái', country: 'Emiratos Árabes', lat: 25.2048, lon: 55.2708 },
      { city: 'Tokio', country: 'Japón', lat: 35.6762, lon: 139.6503 },
      { city: 'Singapur', country: 'Singapur', lat: 1.3521, lon: 103.8198 },
      { city: 'Sídney', country: 'Australia', lat: -33.8688, lon: 151.2093 },
    ];

    try {
      const lats = WORLD_CITIES.map((c) => c.lat).join(',');
      const lons = WORLD_CITIES.map((c) => c.lon).join(',');
      const r = await fetchWithTimeout(
        `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,surface_pressure&timezone=auto`,
        {},
        8000,
      );
      if (r.ok) {
        const arr = (await r.json()) as Array<{ current?: Record<string, number | string> }>;
        const stations = WORLD_CITIES.map((meta, idx) => {
          const c = (Array.isArray(arr) ? arr[idx]?.current : undefined) ?? {};
          const code = Number(c.weather_code ?? 0);
          const { label, emoji } = wmoToSpanish(code);
          return {
            id: `wx-${idx}-${meta.city.toLowerCase().replace(/\s+/g, '-')}`,
            city: meta.city,
            country: meta.country,
            lat: meta.lat,
            lon: meta.lon,
            tempC: Number(c.temperature_2m ?? 0),
            feelsLikeC: Number(c.apparent_temperature ?? c.temperature_2m ?? 0),
            humidity: Math.round(Number(c.relative_humidity_2m ?? 0)),
            cloudCover: Math.round(Number(c.cloud_cover ?? 0)),
            precipitationMm: Number(c.precipitation ?? 0),
            windKmh: Math.round(Number(c.wind_speed_10m ?? 0)),
            windDir: degToDir(Number(c.wind_direction_10m ?? 0)),
            pressureHpa: Math.round(Number(c.surface_pressure ?? 1013)),
            weatherCode: code,
            conditionEs: label,
            emoji,
            updatedAt: String(c.time ?? new Date().toISOString()),
          };
        });
        const payload = { stations, source: 'open-meteo-world-live' };
        setCached('feed:weather:world', payload, 10 * 60 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {
      // Ignore
    }
    return sendJson(res, 200, { stations: [], source: 'unavailable' });
  }

  if (feed === 'outages') {
    const hit = getCached('feed:outages');
    if (hit) return sendJson(res, 200, hit);
    try {
      const nowSec = Math.floor(Date.now() / 1000);
      const fromSec = nowSec - 86400;
      const r = await fetchWithTimeout(
        `https://api.ioda.inetintel.cc.gatech.edu/v2/outages/alerts?from=${fromSec}&until=${nowSec}&limit=40`,
        {},
        8000,
      );
      if (r.ok) {
        const j = (await r.json()) as {
          data?: Array<{
            entity?: { code?: string; name?: string; type?: string; attrs?: { country_code?: string } };
            level?: string;
            datasource?: string;
            time?: number;
          }>;
        };
        const seenPlace = new Set<string>();
        const outages = (j.data ?? [])
          .map((item, idx) => {
            const rawName = item.entity?.name || item.entity?.code || 'Red Regional';
            const name = translateCountryFragment(rawName);
            const cc = item.entity?.attrs?.country_code || item.entity?.code || '';
            const coords = resolveCountryCoords(cc) || resolveCountryCoords(rawName);
            if (!coords) return null;
            const dedupeKey = `${name}-${item.datasource}`;
            if (seenPlace.has(dedupeKey)) return null;
            seenPlace.add(dedupeKey);
            const jitter = ((idx % 5) - 2) * 0.45;
            const nivelEs = item.level === 'critical' ? 'crítica' : 'advertencia';
            return {
              id: `ioda-${idx}-${item.time || idx}`,
              entityName: name,
              entityType: item.entity?.type || 'región',
              countryCode: cc.length === 2 ? cc.toUpperCase() : 'GLB',
              level: item.level === 'critical' ? 'critical' : 'warning',
              datasource: item.datasource || 'bgp',
              lat: coords[0] + jitter,
              lon: coords[1] - jitter,
              time: (item.time ?? nowSec) * 1000,
              summary: `Anomalía de red IODA (${String(item.datasource || 'bgp').toUpperCase()}) en ${name} — severidad ${nivelEs}`,
            };
          })
          .filter(Boolean)
          .slice(0, 24);
        const payload = { outages, source: 'ioda-gatech-live' };
        setCached('feed:outages', payload, 5 * 60 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {
      // Ignore
    }
    return sendJson(res, 200, { outages: [], source: 'unavailable' });
  }

  if (feed === 'gdelt') {
    const hit = getCached('feed:gdelt:es:v2');
    if (hit) return sendJson(res, 200, hit);

    // 1. Fuentes nativas de CIBERSEGURIDAD en español (INCIBE-CERT oficial, Segu-Info AR, Hispasec, ESET LatAm)
    const cyberSources = [
      {
        name: 'INCIBE-CERT (Avisos)',
        domain: 'incibe.es',
        url: 'https://www.incibe.es/incibe-cert/alerta-temprana/avisos/feed',
        defaultPlace: { name: 'España · INCIBE-CERT', lat: 42.59, lon: -5.57 },
      },
      {
        name: 'Segu-Info (AR)',
        domain: 'blog.segu-info.com.ar',
        url: 'https://blog.segu-info.com.ar/feeds/posts/default?alt=rss',
        defaultPlace: { name: 'Argentina · Ciberseguridad', lat: -34.6, lon: -58.38 },
      },
      {
        name: 'Hispasec Una-al-Día',
        domain: 'unaaldia.hispasec.com',
        url: 'https://unaaldia.hispasec.com/feed',
        defaultPlace: { name: 'España · Hispasec', lat: 40.41, lon: -3.7 },
      },
      {
        name: 'WeLiveSecurity (ESET)',
        domain: 'welivesecurity.com/es',
        url: 'https://www.welivesecurity.com/es/rss/feed/',
        defaultPlace: { name: 'Latinoamérica · ESET', lat: -34.65, lon: -58.45 },
      },
    ];

    // 2. Fuentes internacionales en español filtradas por relevancia para Ojo de Dios
    const worldSources = [
      { name: 'BBC Mundo', domain: 'bbc.com/mundo', url: 'https://feeds.bbci.co.uk/mundo/rss.xml' },
      {
        name: 'El País Internacional',
        domain: 'elpais.com',
        url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/internacional/portada',
      },
      { name: 'France 24 Español', domain: 'france24.com/es', url: 'https://www.france24.com/es/rss' },
    ];

    const RELEVANT_OPS_REGEX =
      /(ciber|hacker|hackeo|ransomware|malware|vulnerabilidad|cve|brecha|filtraci|phishing|seguridad|inteligencia|espionaje|guerra|ataque|misil|dron|militar|ejercito|defensa|otan|avion|vuelo|aeropuerto|aereo|terremoto|sismo|temblor|volcan|tsunami|huracan|ciclon|tormenta|incendio|inundacion|apagon|energia|nuclear|satelite|espacio|barco|buque|mar rojo|crisis|emergencia|frontera|protesta|gobierno|sancion)/i;

    const [cyberResponses, worldResponses] = await Promise.all([
      Promise.all(
        cyberSources.map(async (src) => {
          try {
            const r = await fetchWithTimeout(src.url, { headers: { 'User-Agent': 'Mozilla/5.0 GeoEye-F3nix/1.0' } }, 6000);
            return { src, xml: r.ok ? await r.text() : '' };
          } catch {
            return { src, xml: '' };
          }
        }),
      ),
      Promise.all(
        worldSources.map(async (src) => {
          try {
            const r = await fetchWithTimeout(src.url, {}, 6000);
            return { src, xml: r.ok ? await r.text() : '' };
          } catch {
            return { src, xml: '' };
          }
        }),
      ),
    ]);

    const events: Array<Record<string, unknown>> = [];
    const seenTitles = new Set<string>();

    // Procesar noticias de CIBERSEGURIDAD en español primero (prioridad alta!)
    cyberResponses.forEach(({ src, xml }, srcIdx) => {
      if (!xml) return;
      const items = xml.split('<item>').slice(1, 7);
      items.forEach((raw, idx) => {
        const titleM = raw.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>|<title>([\s\S]*?)<\/title>/);
        const descM = raw.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>|<description>([\s\S]*?)<\/description>/);
        const linkM = raw.match(/<link>([\s\S]*?)<\/link>/);
        const title = decodeXmlEntities(titleM?.[1] || titleM?.[2] || '');
        const desc = decodeXmlEntities(descM?.[1] || descM?.[2] || '');
        const link = decodeXmlEntities(linkM?.[1] || `https://${src.domain}`);
        if (!title || seenTitles.has(title)) return;
        seenTitles.add(title);

        const detectedPlace = resolvePlaceFromText(`${title} ${desc}`);
        const basePlace = detectedPlace || src.defaultPlace;
        const jitterLat = (((idx + srcIdx * 2) % 5) - 2) * 0.42;
        const jitterLon = (((idx + srcIdx * 3) % 5) - 2) * 0.52;
        events.push({
          id: `cyber-es-${srcIdx}-${idx}`,
          title,
          locationName: basePlace.name,
          lat: basePlace.lat + jitterLat,
          lon: basePlace.lon + jitterLon,
          url: link,
          domain: src.name,
          count: 1,
          category: 'Ciberseguridad',
        });
      });
    });

    // Procesar noticias geopolíticas / emergencias / aviación / sismos en español (filtrando farándula/deportes)
    worldResponses.forEach(({ src, xml }, srcIdx) => {
      if (!xml) return;
      const items = xml.split('<item>').slice(1);
      items.forEach((raw, idx) => {
        const titleM = raw.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>|<title>([\s\S]*?)<\/title>/);
        const descM = raw.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>|<description>([\s\S]*?)<\/description>/);
        const linkM = raw.match(/<link>([\s\S]*?)<\/link>/);
        const title = decodeXmlEntities(titleM?.[1] || titleM?.[2] || '');
        const desc = decodeXmlEntities(descM?.[1] || descM?.[2] || '');
        const link = decodeXmlEntities(linkM?.[1] || `https://${src.domain}`);
        if (!title || seenTitles.has(title)) return;

        const normCheck = `${title} ${desc}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (!RELEVANT_OPS_REGEX.test(normCheck)) return;

        const place = resolvePlaceFromText(`${title} ${desc}`);
        if (!place) return;
        seenTitles.add(title);
        const jitterLat = (((idx + srcIdx * 3) % 5) - 2) * 0.35;
        const jitterLon = (((idx + srcIdx) % 3) - 1) * 0.45;
        events.push({
          id: `news-es-${srcIdx}-${idx}`,
          title,
          locationName: place.name,
          lat: place.lat + jitterLat,
          lon: place.lon + jitterLon,
          url: link,
          domain: src.name,
          count: 1,
          category: 'Geopolítica & Alertas',
        });
      });
    });

    const payload = { events: events.slice(0, 36), source: 'ciber+mundo-es-live' };
    setCached('feed:gdelt:es:v2', payload, 10 * 60 * 1000);
    return sendJson(res, 200, payload);
  }

  if (feed === 'ships') {
    const hit = getCached('feed:ships');
    if (hit) return sendJson(res, 200, hit);

    const shipTypeLabel = (code?: number): string => {
      if (!code) return 'Buque AIS';
      if (code >= 80 && code < 90) return 'Petrolero';
      if (code >= 70 && code < 80) return 'Carguero';
      if (code >= 60 && code < 70) return 'Pasajeros / Ferry';
      if (code >= 50 && code < 60) return 'Remolcador / Especial';
      if (code >= 30 && code < 40) return 'Pesquero / Patrulla';
      return 'Embarcación AIS';
    };

    try {
      const [locRes, vesRes] = await Promise.all([
        fetchWithTimeout('https://meri.digitraffic.fi/api/ais/v1/locations', {}, 8000),
        fetchWithTimeout('https://meri.digitraffic.fi/api/ais/v1/vessels', {}, 8000).catch(() => null),
      ]);
      if (locRes.ok) {
        const locJson = (await locRes.json()) as {
          features?: Array<{
            mmsi?: number;
            geometry?: { coordinates?: [number, number] };
            properties?: { mmsi?: number; sog?: number; cog?: number; heading?: number };
          }>;
        };
        const vesselMap = new Map<number, { name?: string; shipType?: number; destination?: string }>();
        if (vesRes && vesRes.ok) {
          const vesList = (await vesRes.json()) as Array<{
            mmsi?: number;
            name?: string;
            shipType?: number;
            destination?: string;
          }>;
          if (Array.isArray(vesList)) {
            vesList.forEach((v) => {
              if (v.mmsi) vesselMap.set(v.mmsi, v);
            });
          }
        }

        const ships = (locJson.features ?? [])
          .filter(
            (f) =>
              Array.isArray(f.geometry?.coordinates) &&
              typeof f.properties?.sog === 'number' &&
              f.properties.sog >= 0.8,
          )
          .slice(0, 110)
          .map((f) => {
            const mmsi = Number(f.mmsi ?? f.properties?.mmsi ?? 0);
            const meta = vesselMap.get(mmsi);
            const [lon, lat] = f.geometry!.coordinates!;
            return {
              mmsi: String(mmsi),
              name: meta?.name?.trim() || `VESSEL ${mmsi}`,
              shipType: shipTypeLabel(meta?.shipType),
              lat: Number(lat),
              lon: Number(lon),
              speedKt: Number((f.properties?.sog ?? 0).toFixed(1)),
              heading:
                typeof f.properties?.heading === 'number' && f.properties.heading <= 360
                  ? f.properties.heading
                  : Number(f.properties?.cog ?? 0),
              destination: meta?.destination?.trim() || undefined,
              source: 'Digitraffic Marine AIS',
            };
          });
        const payload = { ships, source: 'digitraffic-ais-live' };
        setCached('feed:ships', payload, 35 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {
      // Ignore
    }
    return sendJson(res, 200, { ships: [], source: 'unavailable' });
  }

  if (feed === 'windy-cameras') {
    const windyKey = String(req?.headers['x-windy-key'] ?? url.searchParams.get('key') ?? getServerWindyKey()).trim();
    if (!windyKey) {
      return sendJson(res, 400, { error: 'Ingresá tu Windy Webcams API Key gratuita en Config.' });
    }
    const lat = Number(url.searchParams.get('lat') ?? '-34.6037');
    const lon = Number(url.searchParams.get('lon') ?? '-58.3816');
    const radius = Math.min(250, Math.max(25, Number(url.searchParams.get('radius') ?? '250')));
    try {
      const r = await fetchWithTimeout(
        `https://api.windy.com/webcams/api/v3/webcams?nearby=${lat.toFixed(3)},${lon.toFixed(3)},${radius}&include=location,images,player&limit=30&lang=es`,
        { headers: { 'x-windy-api-key': windyKey } },
        8000,
      );
      if (!r.ok) {
        const errTxt = await r.text().catch(() => '');
        return sendJson(res, r.status, { error: `Windy API HTTP ${r.status}: ${errTxt.slice(0, 120)}` });
      }
      const j = (await r.json()) as {
        webcams?: Array<{
          webcamId?: number;
          title?: string;
          location?: { city?: string; country?: string; latitude?: number; longitude?: number };
          images?: { current?: { preview?: string } };
          player?: { live?: string; day?: string };
        }>;
      };
      const cameras = (j.webcams ?? [])
        .filter((w) => typeof w.location?.latitude === 'number' && typeof w.location?.longitude === 'number')
        .map((w, idx) => {
          const liveEmbed = w.player?.live || w.player?.day;
          const preview = w.images?.current?.preview;
          return {
            id: `windy-${w.webcamId || idx}`,
            name: `Windy · ${w.title || 'Webcam'}`,
            city: w.location?.city || 'Local',
            country: w.location?.country || 'Global',
            category: 'public',
            stream_type: liveEmbed ? 'iframe' : 'snapshot',
            stream_url: liveEmbed || preview || '',
            poster_url: preview,
            source_network: 'Windy Webcams v3',
            lat: w.location!.latitude!,
            lon: w.location!.longitude!,
            altitude_m: 30,
            heading_deg: (idx * 55) % 360,
            fov_deg: 68,
            range_m: 1100,
            is_public: true,
            description: `Webcam en vivo desde Windy API v3 (${w.location?.city || ''}, ${w.location?.country || ''}).`,
          };
        })
        .filter((c) => Boolean(c.stream_url));
      return sendJson(res, 200, { cameras, source: 'windy-v3-live' });
    } catch (e) {
      return sendJson(res, 502, { error: (e as Error).message });
    }
  }

  if (feed === 'cisa-kev') {
    const hit = getCached('feed:cisa-kev:es');
    if (hit) return sendJson(res, 200, hit);
    try {
      const r = await fetchWithTimeout(
        'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
        {},
        8000,
      );
      if (r.ok) {
        const j = (await r.json()) as {
          vulnerabilities?: Array<{
            cveID?: string;
            vendorProject?: string;
            product?: string;
            vulnerabilityName?: string;
            dateAdded?: string;
            shortDescription?: string;
            knownRansomwareCampaignUse?: string;
          }>;
        };
        const latest = (j.vulnerabilities ?? [])
          .sort((a, b) => String(b.dateAdded || '').localeCompare(String(a.dateAdded || '')))
          .slice(0, 12);
        const items = await Promise.all(
          latest.map(async (v) => {
            const nameEs = await translateEnToEs(v.vulnerabilityName || v.cveID || '');
            const descEs = await translateEnToEs(v.shortDescription || '');
            return {
              cveID: v.cveID || '',
              vendorProject: v.vendorProject || '',
              product: v.product || '',
              vulnerabilityName: nameEs,
              dateAdded: v.dateAdded || '',
              shortDescription: descEs,
              knownRansomware: v.knownRansomwareCampaignUse === 'Known' ? 'Usado en Ransomware' : 'Explotado activamente',
            };
          }),
        );
        const payload = { items, totalCatalog: (j.vulnerabilities ?? []).length, source: 'cisa-kev-es' };
        setCached('feed:cisa-kev:es', payload, 2 * 60 * 60 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {}
    return sendJson(res, 200, { items: [], totalCatalog: 0, source: 'unavailable' });
  }

  if (feed === 'landing-points') {
    const hit = getCached('feed:landing-points');
    if (hit) return sendJson(res, 200, hit);

    // Puntos estratégicos IXP globales + estaciones de aterrizaje de cables submarinos (TeleGeography)
    const MAJOR_IXPS = [
      { id: 'ixp-cabase-ba', name: 'IXP CABASE Buenos Aires', kind: 'ixp', country: 'Argentina', lat: -34.6158, lon: -58.3816, detail: 'Principal punto de intercambio de tráfico de Internet en Argentina' },
      { id: 'ixp-ixbr-sp', name: 'IX.br São Paulo (NIC.br)', kind: 'ixp', country: 'Brasil', lat: -23.5614, lon: -46.6559, detail: 'Mayor IXP de Latinoamérica (+30 Tbps)' },
      { id: 'ixp-decix-fra', name: 'DE-CIX Frankfurt', kind: 'ixp', country: 'Alemania', lat: 50.1167, lon: 8.6833, detail: 'Mayor nodo de intercambio de Internet de Europa' },
      { id: 'ixp-linx-lon', name: 'LINX Londres', kind: 'ixp', country: 'Reino Unido', lat: 51.5095, lon: -0.0044, detail: 'London Internet Exchange — nodo crítico Atlántico' },
      { id: 'ixp-equinix-ash', name: 'Equinix Ashburn (DC)', kind: 'ixp', country: 'EE. UU.', lat: 39.0438, lon: -77.4874, detail: 'Mayor concentración mundial de centros de datos y tránsito IP' },
      { id: 'ixp-amsix', name: 'AMS-IX Ámsterdam', kind: 'ixp', country: 'Países Bajos', lat: 52.3567, lon: 4.9508, detail: 'Amsterdam Internet Exchange — backbone europeo' },
      { id: 'ixp-jpix', name: 'JPIX Tokio', kind: 'ixp', country: 'Japón', lat: 35.6895, lon: 139.6917, detail: 'Japan Internet Exchange — nodo crítico Asia-Pacífico' },
      { id: 'ixp-sgix', name: 'SGIX Singapur', kind: 'ixp', country: 'Singapur', lat: 1.2902, lon: 103.8519, detail: 'Hub submarino del Sudeste Asiático' },
    ];

    const points: Array<Record<string, unknown>> = [...MAJOR_IXPS];
    try {
      const r = await fetchWithTimeout(
        'https://www.submarinecablemap.com/api/v3/landing-point/landing-point-geo.json',
        {},
        9000,
      );
      if (r.ok) {
        const j = (await r.json()) as {
          features?: Array<{
            properties?: { id?: string; name?: string };
            geometry?: { coordinates?: [number, number] };
          }>;
        };
        const feats = j.features ?? [];
        // Priorizar estaciones clave de Sudamérica/Argentina (Las Toninas, Fortaleza, Valparaíso, etc.) + muestreo global
        const priority = feats.filter((f) =>
          /toninas|fortaleza|santos|valparaiso|manta|miami|bilbao|sines|lisbon|marseille|singapore|tokyo|sydney|new york|bude|fujairah|alexandria|cape town/i.test(
            f.properties?.name || '',
          ),
        );
        const sampled = feats.filter((_, idx) => idx % 22 === 0);
        const merged = [...priority, ...sampled];
        const seen = new Set<string>();
        merged.forEach((f, idx) => {
          const id = f.properties?.id || `lp-${idx}`;
          if (seen.has(id) || !Array.isArray(f.geometry?.coordinates)) return;
          seen.add(id);
          const [lon, lat] = f.geometry.coordinates;
          const rawName = f.properties?.name || 'Estación Submarina';
          const parts = rawName.split(',');
          points.push({
            id: `lp-${id}`,
            name: translateCountryFragment(rawName),
            kind: 'landing',
            country: translateCountryFragment((parts[parts.length - 1] || 'Global').trim()),
            lat: Number(lat),
            lon: Number(lon),
            detail: 'Estación costera de aterrizaje de cables submarinos (TeleGeography)',
          });
        });
      }
    } catch {}
    const payload = { points: points.slice(0, 110), source: 'telegeography+ixp' };
    setCached('feed:landing-points', payload, 12 * 60 * 60 * 1000);
    return sendJson(res, 200, payload);
  }

  if (feed === 'space-weather') {
    const hit = getCached('feed:space-weather:es');
    if (hit) return sendJson(res, 200, hit);
    try {
      const [kpRes, alRes] = await Promise.all([
        fetchWithTimeout('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', {}, 6000),
        fetchWithTimeout('https://services.swpc.noaa.gov/products/alerts.json', {}, 6000).catch(() => null),
      ]);
      let kpIndex = 1.0;
      let updatedAt = new Date().toISOString();
      if (kpRes.ok) {
        const rows = (await kpRes.json()) as Array<{ Kp?: number; time_tag?: string }>;
        const last = Array.isArray(rows) ? rows[rows.length - 1] : null;
        if (last && typeof last.Kp === 'number') {
          kpIndex = Number(last.Kp.toFixed(2));
          updatedAt = last.time_tag || updatedAt;
        }
      }
      const stormLevelEs =
        kpIndex >= 8
          ? 'Tormenta G4–G5 (Severa/Extrema)'
          : kpIndex >= 7
            ? 'Tormenta G3 (Fuerte)'
            : kpIndex >= 6
              ? 'Tormenta G2 (Moderada)'
              : kpIndex >= 5
                ? 'Tormenta G1 (Menor)'
                : kpIndex >= 4
                  ? 'Actividad Geomagnética Elevada'
                  : 'Campo Geomagnético Tranquilo';
      const gpsRiskEs =
        kpIndex >= 6
          ? 'Alto riesgo de interferencia en GPS, radio HF y satélites LEO'
          : kpIndex >= 4
            ? 'Posibles fluctuaciones menores en GPS y radio polar'
            : 'Operación normal de satélites, GPS y comunicaciones';
      const auroraLatDeg = Math.max(46, Math.round(67 - kpIndex * 2.2));

      const alerts: Array<{ id: string; time: string; messageEs: string }> = [];
      if (alRes && alRes.ok) {
        const rawAlerts = (await alRes.json()) as Array<{ product_id?: string; issue_datetime?: string; message?: string }>;
        const top3 = (Array.isArray(rawAlerts) ? rawAlerts : []).slice(0, 4);
        for (let i = 0; i < top3.length; i++) {
          const a = top3[i];
          const firstLines = String(a.message || '')
            .split(/\r?\n/)
            .filter((l) => l.trim() && !l.startsWith('Space Weather Message') && !l.startsWith('Serial Number'))
            .slice(0, 3)
            .join(' · ');
          const msgEs = await translateEnToEs(firstLines || 'Aviso espacial NOAA SWPC');
          alerts.push({
            id: `swpc-${i}-${a.product_id || i}`,
            time: a.issue_datetime || updatedAt,
            messageEs: msgEs,
          });
        }
      }

      const payload = { kpIndex, stormLevelEs, gpsRiskEs, auroraLatDeg, updatedAt, alerts };
      setCached('feed:space-weather:es', payload, 15 * 60 * 1000);
      return sendJson(res, 200, payload);
    } catch {}
    return sendJson(res, 200, {
      kpIndex: 1,
      stormLevelEs: 'Sin datos NOAA',
      gpsRiskEs: 'Normal',
      auroraLatDeg: 65,
      updatedAt: new Date().toISOString(),
      alerts: [],
    });
  }

  if (feed === 'launches') {
    const hit = getCached('feed:launches:es');
    if (hit) return sendJson(res, 200, hit);
    try {
      const r = await fetchWithTimeout('https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=10', {}, 8000);
      if (r.ok) {
        const j = (await r.json()) as {
          results?: Array<{
            id?: string;
            name?: string;
            net?: string;
            status?: { name?: string };
            launch_service_provider?: { name?: string };
            mission?: { description?: string };
            pad?: { name?: string; latitude?: string; longitude?: string; location?: { name?: string } };
            webcast_live?: boolean;
          }>;
        };
        const statusEsMap = (s?: string) => {
          const l = (s || '').toLowerCase();
          if (l.includes('go')) return 'Confirmado para despegue';
          if (l.includes('tbc')) return 'Por confirmar (TBC)';
          if (l.includes('tbd')) return 'Fecha estimada (TBD)';
          if (l.includes('hold')) return 'En espera';
          return 'Programado';
        };
        const raw = (j.results ?? []).filter(
          (l) => Number.isFinite(Number(l.pad?.latitude)) && Number.isFinite(Number(l.pad?.longitude)),
        );
        const launches = await Promise.all(
          raw.slice(0, 8).map(async (l, idx) => {
            const descEs = l.mission?.description
              ? await translateEnToEs(l.mission.description.slice(0, 260))
              : 'Misión espacial programada.';
            return {
              id: l.id || `launch-${idx}`,
              name: l.name || 'Lanzamiento Espacial',
              provider: l.launch_service_provider?.name || 'Agencia Espacial',
              padName: l.pad?.name || 'Plataforma de lanzamiento',
              locationName: translateCountryFragment(l.pad?.location?.name || 'Puerto espacial'),
              net: l.net || new Date().toISOString(),
              statusEs: statusEsMap(l.status?.name),
              missionSummary: descEs,
              lat: Number(l.pad!.latitude),
              lon: Number(l.pad!.longitude),
              url: `https://spacelaunchnow.me/launch/${l.id || ''}`,
            };
          }),
        );
        const payload = { launches, source: 'launch-library-2' };
        setCached('feed:launches:es', payload, 30 * 60 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {}
    return sendJson(res, 200, { launches: [], source: 'unavailable' });
  }

  if (feed === 'radios') {
    const cc = String(url.searchParams.get('country') ?? 'AR').toUpperCase().slice(0, 2);
    const cacheKey = `feed:radios:${cc}`;
    const hit = getCached(cacheKey);
    if (hit) return sendJson(res, 200, hit);
    try {
      const endpoint =
        cc === 'ES' || cc === 'AR' || cc === 'MX' || cc === 'CL' || cc === 'CO' || cc === 'UY' || cc === 'US' || cc === 'GB' || cc === 'JP'
          ? `https://de1.api.radio-browser.info/json/stations/search?countrycode=${cc}&limit=12&order=votes&reverse=true&hidebroken=true`
          : `https://de1.api.radio-browser.info/json/stations/search?language=spanish&limit=12&order=votes&reverse=true&hidebroken=true`;
      const r = await fetchWithTimeout(endpoint, {}, 6500);
      if (r.ok) {
        const list = (await r.json()) as Array<{
          stationuuid?: string;
          name?: string;
          country?: string;
          language?: string;
          tags?: string;
          url_resolved?: string;
          favicon?: string;
        }>;
        const stations = (Array.isArray(list) ? list : [])
          .filter((s) => s.url_resolved && /^https?:\/\//i.test(s.url_resolved))
          .slice(0, 10)
          .map((s, idx) => ({
            id: s.stationuuid || `radio-${cc}-${idx}`,
            name: (s.name || 'Radio en vivo').trim(),
            country: translateCountryFragment(s.country || cc),
            language: s.language || 'español',
            tags: s.tags || 'noticias',
            streamUrl: s.url_resolved!,
            favicon: s.favicon || undefined,
          }));
        const payload = { stations, country: cc };
        setCached(cacheKey, payload, 20 * 60 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {}
    return sendJson(res, 200, { stations: [], country: cc });
  }

  if (feed === 'place-search') {
    const q = String(url.searchParams.get('q') ?? '').trim();
    if (q.length < 2) return sendJson(res, 200, { results: [] });
    const cacheKey = `place:v2:${q.toLowerCase()}`;
    const hit = getCached(cacheKey);
    if (hit) return sendJson(res, 200, hit);
    try {
      // 1) Open-Meteo Geocoding API (gratis, $0, rapidísima, en español)
      const om = await fetchWithTimeout(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=7&language=es&format=json`,
        {},
        5500,
      );
      if (om.ok) {
        const j = (await om.json()) as {
          results?: Array<{
            name?: string;
            admin1?: string;
            country?: string;
            latitude?: number;
            longitude?: number;
            feature_code?: string;
          }>;
        };
        const raw = Array.isArray(j.results) ? j.results : [];
        if (raw.length > 0) {
          const results = raw
            .filter((x) => Number.isFinite(Number(x.latitude)) && Number.isFinite(Number(x.longitude)))
            .map((x) => {
              const city = x.name || q;
              const region = x.admin1 || '';
              const country = x.country || '';
              const parts = [city, region && region !== city ? region : '', country].filter(Boolean);
              return {
                name: parts.join(', '),
                city,
                region,
                country,
                lat: Number(x.latitude),
                lon: Number(x.longitude),
                type: x.feature_code || 'ciudad',
              };
            });
          const payload = { results };
          setCached(cacheKey, payload, 60 * 60 * 1000);
          return sendJson(res, 200, payload);
        }
      }
      // 2) Fallback Nominatim (calles, puntos específicos o lugares pequeños)
      const r = await fetchWithTimeout(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=6&accept-language=es`,
        { headers: { 'User-Agent': 'Ojo-F3nix/1.5 (OSINT Globe)' } },
        6000,
      );
      if (r.ok) {
        const list = (await r.json()) as Array<{ display_name?: string; lat?: string; lon?: string; type?: string }>;
        const results = (Array.isArray(list) ? list : [])
          .filter((x) => Number.isFinite(Number(x.lat)) && Number.isFinite(Number(x.lon)))
          .map((x) => {
            const parts = (x.display_name || q).split(',').map((s) => s.trim());
            return {
              name: x.display_name || q,
              city: parts[0] || q,
              country: parts[parts.length - 1] || '',
              lat: Number(x.lat),
              lon: Number(x.lon),
              type: x.type || 'lugar',
            };
          });
        const payload = { results };
        setCached(cacheKey, payload, 60 * 60 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {}
    return sendJson(res, 200, { results: [] });
  }

  if (feed === 'service-status') {
    const hit = getCached('feed:service-status');
    if (hit) return sendJson(res, 200, hit);

    const PROVIDERS = [
      { id: 'cloudflare', name: 'Cloudflare', api: 'https://www.cloudflarestatus.com/api/v2/status.json', url: 'https://www.cloudflarestatus.com' },
      { id: 'github', name: 'GitHub', api: 'https://www.githubstatus.com/api/v2/status.json', url: 'https://www.githubstatus.com' },
      { id: 'discord', name: 'Discord', api: 'https://discordstatus.com/api/v2/status.json', url: 'https://discordstatus.com' },
      { id: 'openai', name: 'OpenAI / ChatGPT', api: 'https://status.openai.com/api/v2/status.json', url: 'https://status.openai.com' },
      { id: 'vercel', name: 'Vercel', api: 'https://www.vercel-status.com/api/v2/status.json', url: 'https://www.vercel-status.com' },
      { id: 'supabase', name: 'Supabase', api: 'https://status.supabase.com/api/v2/status.json', url: 'https://status.supabase.com' },
      { id: 'reddit', name: 'Reddit', api: 'https://www.redditstatus.com/api/v2/status.json', url: 'https://www.redditstatus.com' },
    ];

    const indicatorToEs = (ind: string): { statusEs: string; indicator: 'none' | 'minor' | 'major' | 'critical' | 'unknown' } => {
      if (ind === 'none') return { indicator: 'none', statusEs: 'Operativo' };
      if (ind === 'minor') return { indicator: 'minor', statusEs: 'Incidente menor' };
      if (ind === 'major') return { indicator: 'major', statusEs: 'Caída parcial' };
      if (ind === 'critical') return { indicator: 'critical', statusEs: 'Caída crítica' };
      return { indicator: 'unknown', statusEs: 'Sin datos' };
    };

    const services = await Promise.all(
      PROVIDERS.map(async (p) => {
        try {
          const r = await fetchWithTimeout(p.api, {}, 5000);
          if (r.ok) {
            const j = (await r.json()) as {
              page?: { updated_at?: string };
              status?: { indicator?: string; description?: string };
            };
            const ind = j.status?.indicator || 'unknown';
            const mapped = indicatorToEs(ind);
            const rawDesc = j.status?.description || '';
            const descEs =
              ind === 'none'
                ? 'Todos los sistemas operativos'
                : rawDesc
                  ? await translateEnToEs(rawDesc)
                  : mapped.statusEs;
            return {
              id: p.id,
              name: p.name,
              indicator: mapped.indicator,
              statusEs: mapped.statusEs,
              descriptionEs: descEs,
              url: p.url,
              updatedAt: j.page?.updated_at || new Date().toISOString(),
            };
          }
        } catch {}
        return {
          id: p.id,
          name: p.name,
          indicator: 'unknown' as const,
          statusEs: 'Sin respuesta',
          descriptionEs: 'No se pudo consultar el estado oficial.',
          url: p.url,
          updatedAt: new Date().toISOString(),
        };
      }),
    );

    const payload = { services, updatedAt: new Date().toISOString() };
    setCached('feed:service-status', payload, 2 * 60 * 1000);
    return sendJson(res, 200, payload);
  }

  if (feed === 'tor-nodes') {
    const data = await getTorExitData();
    return sendJson(res, 200, { nodes: data.nodes, source: 'tor-onionoo' });
  }

  if (feed === 'gpsjam') {
    const hit = getCached('feed:gpsjam');
    if (hit) return sendJson(res, 200, hit);
    try {
      const mRes = await fetchWithTimeout('https://gpsjam.org/data/manifest.csv', {}, 7000);
      if (mRes.ok) {
        const mTxt = await mRes.text();
        const mLines = mTxt.trim().split(/\r?\n/).filter(Boolean);
        const lastRow = mLines[mLines.length - 1] || '';
        const dateStr = lastRow.split(',')[0]?.trim();
        if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
          const csvRes = await fetchWithTimeout(`https://gpsjam.org/data/${dateStr}-h3_4.csv`, {}, 9000);
          if (csvRes.ok) {
            const csv = await csvRes.text();
            const candidates: Array<{ hex: string; good: number; bad: number; ratio: number }> = [];
            const rows = csv.split(/\r?\n/);
            for (let i = 1; i < rows.length; i++) {
              const parts = rows[i].split(',');
              if (parts.length < 3) continue;
              const hex = parts[0].trim();
              const good = Number(parts[1]);
              const bad = Number(parts[2]);
              const total = good + bad;
              if (!hex || bad < 2 || total < 3) continue;
              const ratio = bad / total;
              if (ratio >= 0.1) {
                candidates.push({ hex, good, bad, ratio });
              }
            }
            candidates.sort((a, b) => b.ratio * Math.log(b.bad + 1) - a.ratio * Math.log(a.bad + 1));
            const zones = candidates.slice(0, 180).map((c) => {
              const [lat, lon] = cellToLatLng(c.hex);
              const boundary = cellToBoundary(c.hex) as Array<[number, number]>;
              return {
                hex: c.hex,
                lat,
                lon,
                boundary,
                goodAircraft: c.good,
                badAircraft: c.bad,
                ratio: Number((c.ratio * 100).toFixed(1)),
                level: c.ratio >= 0.3 ? ('high' as const) : ('medium' as const),
                date: dateStr,
              };
            });
            const payload = { zones, date: dateStr, source: 'gpsjam.org' };
            setCached('feed:gpsjam', payload, 2 * 60 * 60 * 1000);
            return sendJson(res, 200, payload);
          }
        }
      }
    } catch {}
    return sendJson(res, 200, { zones: [], date: '', source: 'unavailable' });
  }

  if (feed === 'marine') {
    const lat = Number(url.searchParams.get('lat'));
    const lon = Number(url.searchParams.get('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return sendJson(res, 400, { error: 'Coordenadas inválidas' });
    }
    const mKey = `feed:marine:${lat.toFixed(1)}:${lon.toFixed(1)}`;
    const mHit = getCached(mKey);
    if (mHit) return sendJson(res, 200, mHit);
    const marine = await fetchMarineAtPoint(lat, lon);
    const payload = { marine };
    setCached(mKey, payload, 10 * 60 * 1000);
    return sendJson(res, 200, payload);
  }

  if (feed === 'firms-fires') {
    const hit = getCached('feed:firms-fires');
    if (hit) return sendJson(res, 200, hit);
    try {
      const r = await fetchWithTimeout(
        'https://firms.modaps.eosdis.nasa.gov/data/active_fire/modis-c6.1/csv/MODIS_C6_1_Global_24h.csv',
        {},
        9000,
      );
      if (r.ok) {
        const csv = await r.text();
        const lines = csv.trim().split(/\r?\n/);
        const saList: Array<{
          id: string;
          lat: number;
          lon: number;
          brightnessK: number;
          frpMw: number;
          confidence: number;
          satellite: string;
          acqDate: string;
          acqTime: string;
          dayNight: 'D' | 'N';
        }> = [];
        const globalList: typeof saList = [];

        for (let i = 1; i < lines.length; i++) {
          const p = lines[i].split(',');
          if (p.length < 13) continue;
          const lat = Number(p[0]);
          const lon = Number(p[1]);
          const brightnessK = Number(p[2]);
          const confidence = Number(p[8]);
          const frpMw = Number(p[11]);
          if (!Number.isFinite(lat) || !Number.isFinite(lon) || confidence < 70) continue;

          const satCode = p[7]?.trim();
          const item = {
            id: `firms-${i}-${lat.toFixed(2)}-${lon.toFixed(2)}`,
            lat,
            lon,
            brightnessK: Number(brightnessK.toFixed(1)),
            frpMw: Number(frpMw.toFixed(1)),
            confidence,
            satellite: satCode === 'A' ? 'NASA Aqua (MODIS)' : satCode === 'T' ? 'NASA Terra (MODIS)' : `Satélite ${satCode || 'MODIS'}`,
            acqDate: p[5] || '',
            acqTime: p[6] ? `${p[6].slice(0, 2)}:${p[6].slice(2, 4)} UTC` : '',
            dayNight: (p[12]?.trim() === 'N' ? 'N' : 'D') as 'D' | 'N',
          };

          const isSouthAmerica = lat <= 13 && lat >= -56 && lon >= -82 && lon <= -34;
          if (isSouthAmerica) {
            saList.push(item);
          } else if (confidence >= 80 && frpMw >= 25) {
            globalList.push(item);
          }
        }

        // Priorizar los focos más intensos (FRP MW) sin saturar la pantalla (máx 240 puntos limpios)
        saList.sort((a, b) => b.frpMw - a.frpMw);
        globalList.sort((a, b) => b.frpMw - a.frpMw);
        const fires = [...saList.slice(0, 110), ...globalList.slice(0, 130)];
        const payload = { fires, totalRaw: lines.length - 1, source: 'nasa-firms-modis-24h' };
        setCached('feed:firms-fires', payload, 30 * 60 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {}
    return sendJson(res, 200, { fires: [], totalRaw: 0, source: 'unavailable' });
  }

  if (feed === 'kiwi-sdr') {
    const hit = getCached('feed:kiwi-sdr');
    if (hit) return sendJson(res, 200, hit);
    try {
      const r = await fetchWithTimeout('http://rx.linkfanel.net/kiwisdr_com.js', {}, 9000);
      if (r.ok) {
        const txt = await r.text();
        const blocks = txt.split(/\r?\n\t\},\s*\r?\n\t\{/);
        const pick = (block: string, key: string) => {
          const m = block.match(new RegExp(`"${key}":"([^"]*)"`));
          return m ? m[1] : '';
        };

        const saStations: Array<{
          id: string;
          name: string;
          location: string;
          lat: number;
          lon: number;
          url: string;
          users: number;
          maxUsers: number;
          antenna: string;
          bands: string;
          snr: string;
        }> = [];
        const worldStations: typeof saStations = [];

        for (const b of blocks) {
          if (pick(b, 'status') !== 'active' || pick(b, 'offline') !== 'no') continue;
          const gpsMatch = pick(b, 'gps').match(/\((-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\)/);
          const sdrUrl = pick(b, 'url');
          if (!gpsMatch || !/^https?:\/\//i.test(sdrUrl)) continue;
          const lat = Number(gpsMatch[1]);
          const lon = Number(gpsMatch[2]);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          const users = Number(pick(b, 'users') || 0);
          const maxUsers = Number(pick(b, 'users_max') || 4);
          if (users >= maxUsers) continue; // Solo receptores con cupo disponible para escuchar ya

          const rec = {
            id: pick(b, 'id') || `kiwi-${saStations.length + worldStations.length}`,
            name: pick(b, 'name') || 'Receptor KiwiSDR',
            location: translateCountryFragment(pick(b, 'loc') || 'Receptor SDR'),
            lat,
            lon,
            url: sdrUrl,
            users,
            maxUsers,
            antenna: pick(b, 'antenna') || 'Antena HF 0–30 MHz',
            bands: '0–30 MHz (Onda Corta / HF)',
            snr: pick(b, 'snr') || '',
          };

          const isLatAm = lat <= 32 && lat >= -56 && lon >= -118 && lon <= -34;
          if (isLatAm) saStations.push(rec);
          else worldStations.push(rec);
        }

        // Selección bien repartida (~65 receptores limpios sin amontonar)
        const step = Math.max(1, Math.floor(worldStations.length / 40));
        const sampledWorld = worldStations.filter((_, idx) => idx % step === 0).slice(0, 40);
        const stations = [...saStations.slice(0, 28), ...sampledWorld];

        const payload = { stations, totalActive: saStations.length + worldStations.length, source: 'kiwisdr-public' };
        setCached('feed:kiwi-sdr', payload, 30 * 60 * 1000);
        return sendJson(res, 200, payload);
      }
    } catch {}
    return sendJson(res, 200, { stations: [], totalActive: 0, source: 'unavailable' });
  }

  if (feed === 'markets') {
    const hit = getCached('feed:markets');
    if (hit) return sendJson(res, 200, hit);

    const [dolarRes, cgRes] = await Promise.all([
      fetchWithTimeout('https://dolarapi.com/v1/dolares', {}, 5500).catch(() => null),
      fetchWithTimeout(
        'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,tether,solana&vs_currencies=usd&include_24hr_change=true',
        {},
        5500,
      ).catch(() => null),
    ]);

    const wantedCasas = new Set(['oficial', 'blue', 'bolsa', 'contadoconliqui', 'cripto', 'tarjeta']);
    let dollars: Array<{ casa: string; nombre: string; compra: number; venta: number; updatedAt: string }> = [];
    if (dolarRes && dolarRes.ok) {
      try {
        const list = (await dolarRes.json()) as Array<{
          casa?: string;
          nombre?: string;
          compra?: number;
          venta?: number;
          fechaActualizacion?: string;
        }>;
        dollars = (Array.isArray(list) ? list : [])
          .filter((d) => wantedCasas.has(String(d.casa || '').toLowerCase()))
          .map((d) => ({
            casa: String(d.casa || ''),
            nombre: d.casa === 'bolsa' ? 'MEP' : d.casa === 'contadoconliqui' ? 'CCL' : String(d.nombre || d.casa || 'USD'),
            compra: Number(d.compra ?? 0),
            venta: Number(d.venta ?? 0),
            updatedAt: String(d.fechaActualizacion || new Date().toISOString()),
          }));
      } catch {}
    }

    const cryptos: Array<{ id: string; symbol: string; name: string; usd: number; change24h: number }> = [];
    if (cgRes && cgRes.ok) {
      try {
        const cg = (await cgRes.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
        const meta: Array<[string, string, string]> = [
          ['bitcoin', 'BTC', 'Bitcoin'],
          ['ethereum', 'ETH', 'Ethereum'],
          ['tether', 'USDT', 'Tether'],
          ['solana', 'SOL', 'Solana'],
        ];
        for (const [id, symbol, name] of meta) {
          if (cg[id] && typeof cg[id].usd === 'number') {
            cryptos.push({
              id,
              symbol,
              name,
              usd: Number(cg[id].usd),
              change24h: Number((cg[id].usd_24h_change ?? 0).toFixed(2)),
            });
          }
        }
      } catch {}
    }

    const payload = { dollars, cryptos, updatedAt: new Date().toISOString() };
    setCached('feed:markets', payload, 5 * 60 * 1000);
    return sendJson(res, 200, payload);
  }

  if (feed === 'my-location') {
    const xff = req?.headers?.['x-forwarded-for'];
    const realIpHeader = req?.headers?.['x-real-ip'];
    const clientIp =
      (Array.isArray(xff) ? xff[0] : xff)?.split(',')[0]?.trim() ||
      (Array.isArray(realIpHeader) ? realIpHeader[0] : realIpHeader)?.trim() ||
      '';
    const lookupUrl =
      IS_PUBLIC_CLOUD && clientIp && IPV4_REGEX.test(clientIp) && !isPrivateLanIpv4(clientIp)
        ? `https://ipwho.is/${encodeURIComponent(clientIp)}`
        : 'https://ipwho.is/';
    try {
      const r = await fetchWithTimeout(lookupUrl, {}, 5500);
      if (r.ok) {
        const j = (await r.json()) as {
          ip?: string;
          city?: string;
          country?: string;
          latitude?: number;
          longitude?: number;
        };
        if (typeof j.latitude === 'number' && typeof j.longitude === 'number') {
          return sendJson(res, 200, {
            city: j.city || 'Tu Ciudad',
            country: translateCountryFragment(j.country || 'Mundo'),
            lat: j.latitude,
            lon: j.longitude,
            ip: j.ip || clientIp || null,
          });
        }
      }
    } catch {}
    return sendJson(res, 200, {
      city: 'Buenos Aires',
      country: 'Argentina',
      lat: -34.6037,
      lon: -58.3816,
      ip: null,
    });
  }

  sendJson(res, 404, { error: `Feed desconocido: ${feed}` });
}

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  if (!req.url || !req.url.startsWith('/api/')) {
    return false;
  }
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, apikey, x-windy-key');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/shodan-audit') {
      const target = url.searchParams.get('target') ?? '';
      await handleShodanAudit(target, res, req);
      return true;
    }
    if (url.pathname === '/api/cve-info') {
      const id = url.searchParams.get('id') ?? '';
      await handleCveInfo(id, res);
      return true;
    }
    if (url.pathname === '/api/subdomains') {
      const domain = url.searchParams.get('domain') ?? '';
      await handleSubdomains(domain, res);
      return true;
    }
    if (url.pathname === '/api/telegram-notify') {
      await handleTelegramNotify(req, res);
      return true;
    }
    if (url.pathname === '/api/pwned-range') {
      const prefix = (url.searchParams.get('prefix') || '').trim().toUpperCase();
      if (!/^[0-9A-F]{5}$/.test(prefix)) {
        sendJson(res, 400, { error: 'Prefijo SHA-1 inválido (deben ser 5 caracteres hex).' });
        return true;
      }
      try {
        const r = await fetchWithTimeout(
          `https://api.pwnedpasswords.com/range/${prefix}`,
          { headers: { 'Add-Padding': 'true', 'User-Agent': 'Ojo-F3nix/1.3' } },
          6000,
        );
        if (!r.ok) {
          sendJson(res, 502, { error: 'No se pudo consultar HaveIBeenPwned en este momento.' });
          return true;
        }
        const text = await r.text();
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(text);
      } catch {
        sendJson(res, 502, { error: 'Error consultando HaveIBeenPwned.' });
      }
      return true;
    }
    if (url.pathname === '/api/phishing-check') {
      const q = url.searchParams.get('q') ?? '';
      await handlePhishingCheck(q, res);
      return true;
    }
    if (url.pathname === '/api/app/update-check') {
      const force = url.searchParams.get('force') === '1';
      await handleAppUpdateCheck(force, res);
      return true;
    }
    if (url.pathname.startsWith('/api/feeds/')) {
      const feed = url.pathname.replace('/api/feeds/', '').split('/')[0];
      await handleLiveFeed(feed, url, res, req);
      return true;
    }
    return false;
  } catch (err) {
    sendJson(res, 500, { error: `Proxy error: ${(err as Error).message}` });
    return true;
  }
}

export function geoeyeDevProxyPlugin(): Plugin {
  return {
    name: 'geoeye-f3nix-dev-proxy',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const handled = await handleApiRequest(req, res);
        if (!handled) next();
      });
    },
  };
}
