import type { DetectedService, RiskLevel } from '../types/geoeye';

export interface ParsedNmapHost {
  ip: string;
  hostnames: string[];
  openPorts: number[];
  services: DetectedService[];
  cpes: string[];
  osGuess: string | null;
  riskLevel: RiskLevel;
}

const RISKY_PORTS = new Set([21, 22, 23, 445, 3389, 5900, 6379, 9200, 27017]);

/**
 * Parsea reportes XML estándar de Nmap (`nmap -oX reporte.xml ...`) 100% localmente en el navegador.
 * Permite visualizar auditorías propias/autorizadas en el globo 3D y el Inspector sin enviar datos a terceros.
 */
export function parseNmapXml(xmlText: string): ParsedNmapHost[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parseErr = doc.querySelector('parsererror');
  if (parseErr) {
    throw new Error('El archivo no es un XML válido de Nmap (generalo con `nmap -oX reporte.xml ...`).');
  }

  const hostNodes = Array.from(doc.querySelectorAll('nmaprun > host'));
  const hosts: ParsedNmapHost[] = [];

  for (const hostEl of hostNodes) {
    const statusState = hostEl.querySelector('status')?.getAttribute('state');
    if (statusState && statusState !== 'up') continue;

    const addrEl =
      hostEl.querySelector('address[addrtype="ipv4"]') || hostEl.querySelector('address[addrtype="ipv6"]');
    const ip = addrEl?.getAttribute('addr')?.trim();
    if (!ip) continue;

    const hostnames = Array.from(hostEl.querySelectorAll('hostnames > hostname'))
      .map((h) => h.getAttribute('name')?.trim() || '')
      .filter(Boolean);

    const openPorts: number[] = [];
    const services: DetectedService[] = [];
    const cpeSet = new Set<string>();

    const portEls = Array.from(hostEl.querySelectorAll('ports > port'));
    for (const pEl of portEls) {
      const state = pEl.querySelector('state')?.getAttribute('state');
      if (state !== 'open') continue;
      const portNum = Number(pEl.getAttribute('portid'));
      if (!Number.isFinite(portNum)) continue;
      openPorts.push(portNum);

      const protocol = (pEl.getAttribute('protocol') || 'tcp').toUpperCase();
      const svcEl = pEl.querySelector('service');
      const name = svcEl?.getAttribute('name') || 'unknown';
      const product = svcEl?.getAttribute('product') || undefined;
      const version = svcEl?.getAttribute('version') || undefined;
      services.push({ port: portNum, protocol, name, product, version });

      Array.from(pEl.querySelectorAll('service > cpe')).forEach((c) => {
        const val = c.textContent?.trim();
        if (val) cpeSet.add(val);
      });
    }

    const osEl = hostEl.querySelector('os > osmatch');
    const osGuess = osEl ? `${osEl.getAttribute('name')} (${osEl.getAttribute('accuracy') || '?'}%)` : null;

    const hasRisky = openPorts.some((p) => RISKY_PORTS.has(p));
    const riskLevel: RiskLevel =
      hasRisky && openPorts.length >= 4 ? 'high' : hasRisky ? 'medium' : openPorts.length >= 6 ? 'medium' : 'low';

    hosts.push({
      ip,
      hostnames,
      openPorts,
      services,
      cpes: Array.from(cpeSet),
      osGuess,
      riskLevel,
    });
  }

  return hosts;
}

export function formatCpeLabel(cpe: string): string {
  // Convierte `cpe:/a:nginx:nginx:1.18.0` o `cpe:2.3:a:openbsd:openssh:8.9:...` en etiqueta legible
  const clean = cpe.replace(/^cpe:(\/|2\.3:)/i, '');
  const parts = clean.split(':').filter(Boolean);
  if (parts.length >= 4) {
    const product = parts[2];
    const version = parts[3] && parts[3] !== '*' && parts[3] !== '-' ? parts[3] : '';
    return version ? `${product} ${version}` : product;
  }
  if (parts.length >= 3) return `${parts[1]} ${parts[2]}`;
  return cpe;
}
