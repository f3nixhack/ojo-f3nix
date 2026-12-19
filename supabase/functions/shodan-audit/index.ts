// Supabase Edge Function: shodan-audit
// 100% Gratis ($0, sin API key):
// - Cloudflare DoH (resolución DNS segura)
// - Shodan InternetDB (puertos abiertos, CPEs, tags, hostnames y CVEs)
// - crt.sh (certificados SSL y vencimiento)
// - ipwho.is (geolocalización + ASN/ISP)

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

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

async function resolveDomain(domain: string): Promise<string | null> {
  const res = await fetch(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`,
    { headers: { Accept: 'application/dns-json' } },
  );
  if (!res.ok) return null;
  const data = await res.json();
  const answer = (data.Answer ?? []).find((a: { type: number; data: string }) => a.type === 1);
  return answer?.data ?? null;
}

async function fetchSslInfo(domain: string): Promise<{ ssl_expires_at: string | null; ssl_issuer: string | null }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://crt.sh/?q=${encodeURIComponent(domain)}&output=json`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { ssl_expires_at: null, ssl_issuer: null };
    const certs = await res.json();
    if (!Array.isArray(certs) || certs.length === 0) {
      return { ssl_expires_at: null, ssl_issuer: null };
    }
    const sorted = certs
      .filter((c: { not_after?: string }) => c.not_after)
      .sort((a: { not_after: string }, b: { not_after: string }) =>
        new Date(b.not_after).getTime() - new Date(a.not_after).getTime(),
      );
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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    let rawTarget = url.searchParams.get('target')?.trim() ?? '';
    if (!rawTarget && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      rawTarget = String(body.target ?? '').trim();
    }

    if (!rawTarget) {
      return new Response(JSON.stringify({ error: 'Parámetro target requerido (IP o dominio)' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Limpiar prefijos http(s):// y paths si el usuario pegó una URL completa
    const cleaned = rawTarget
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .split(':')[0]
      .toLowerCase();

    let ip = cleaned;
    let domain: string | null = null;

    if (!IPV4_REGEX.test(cleaned)) {
      if (!DOMAIN_REGEX.test(cleaned)) {
        return new Response(JSON.stringify({ error: 'Formato inválido: ingresá una IP pública o dominio válido' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      domain = cleaned;
      const resolved = await resolveDomain(domain);
      if (!resolved) {
        return new Response(JSON.stringify({ error: `No se pudo resolver DNS (A) para ${domain}` }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      ip = resolved;
    }

    if (!isValidPublicIpv4(ip)) {
      return new Response(
        JSON.stringify({ error: 'Solo se permiten IPs públicas válidas (IPs privadas/locales bloqueadas por seguridad)' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const [shodanRes, geoRes, sslInfo] = await Promise.all([
      fetch(`https://internetdb.shodan.io/${encodeURIComponent(ip)}`),
      fetch(`https://ipwho.is/${encodeURIComponent(ip)}`),
      domain ? fetchSslInfo(domain) : Promise.resolve({ ssl_expires_at: null, ssl_issuer: null }),
    ]);

    const shodanData = shodanRes.ok
      ? await shodanRes.json()
      : { ip, ports: [], cpes: [], hostnames: [], tags: [], vulns: [] };

    const geoData = geoRes.ok ? await geoRes.json() : {};

    const openPorts: number[] = Array.isArray(shodanData.ports) ? shodanData.ports : [];
    const cves: string[] = Array.isArray(shodanData.vulns) ? shodanData.vulns : [];
    const cpes: string[] = Array.isArray(shodanData.cpes) ? shodanData.cpes : [];
    const tags: string[] = Array.isArray(shodanData.tags) ? shodanData.tags : [];
    const hostnames: string[] = Array.isArray(shodanData.hostnames) ? shodanData.hostnames : [];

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
      city: geoData.city ?? 'Desconocida',
      country_code: geoData.country_code ?? '??',
      country: geoData.country ?? 'Desconocido',
      org: geoData.connection?.org || geoData.connection?.isp || 'ASN Público',
      asn: geoData.connection?.asn ? `AS${geoData.connection.asn}` : null,
      ssl_expires_at: sslInfo.ssl_expires_at,
      ssl_issuer: sslInfo.ssl_issuer,
      risk_level: computeRiskLevel(openPorts, cves),
      indexed_by_shodan: shodanRes.ok,
      last_scanned_at: new Date().toISOString(),
    };

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: `Error interno: ${(err as Error).message}` }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
