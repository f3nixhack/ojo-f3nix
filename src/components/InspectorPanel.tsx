import { useEffect, useState } from 'react';
import {
  Activity,
  Anchor,
  Cable,
  Calendar,
  CloudRain,
  Cpu,
  Crosshair,
  Download,
  ExternalLink,
  Flame,
  GitBranch,
  History,
  LocateFixed,
  Newspaper,
  Pin,
  Plane,
  Radar,
  Radio,
  RefreshCw,
  Rocket,
  Satellite,
  Server,
  ShieldAlert,
  StickyNote,
  Trash2,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import type { CameraFeed, CveDetail, MarineConditions, MonitoredAsset, SelectedEntity, TrackTarget } from '../types/geoeye';
import { fetchCveDetail, fetchMarinePoint } from '../lib/api';
import { formatCpeLabel } from '../lib/nmapParser';
import { CameraPlayer } from './CameraPlayer';

interface InspectorPanelProps {
  selected: SelectedEntity | null;
  pinnedCameraIds: string[];
  isScanning: boolean;
  pauseEmbeds?: boolean;
  trackTarget: TrackTarget | null;
  onClose: () => void;
  onFlyTo: (lat: number, lon: number, height?: number) => void;
  onCorrelate: (originName: string, lat: number, lon: number, radiusKm?: number) => void;
  onRescanAsset: (asset: MonitoredAsset) => void;
  onMapSubdomains: (domain: string) => void;
  onDeleteAsset: (id: string) => void;
  onDeleteNote?: (id: string) => void;
  onAuditIp: (ip: string) => void;
  onTogglePinCamera: (id: string) => void;
  onOpenEdgeAi: (cam?: CameraFeed) => void;
  onToggleTrack: (target: TrackTarget | null) => void;
  onOpenWeather7d?: (city: string, country: string, lat: number, lon: number) => void;
}

const RISKY_PORTS = new Set([21, 22, 23, 445, 3389, 5900, 6379, 9200, 27017]);

function riskLabelEs(risk: MonitoredAsset['risk_level']): string {
  if (risk === 'critical') return 'CRÍTICO';
  if (risk === 'high') return 'ALTO';
  if (risk === 'medium') return 'MEDIO';
  return 'BAJO';
}

function riskBadgeClass(risk: MonitoredAsset['risk_level']) {
  if (risk === 'critical') return 'bg-rose-500/20 text-rose-300 border-rose-500/50';
  if (risk === 'high') return 'bg-orange-500/20 text-orange-300 border-orange-500/50';
  if (risk === 'medium') return 'bg-amber-500/20 text-amber-300 border-amber-500/50';
  return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50';
}

function downloadAssetReportMd(asset: MonitoredAsset) {
  const nowStr = new Date().toLocaleString('es-AR');
  const lines = [
    `# Informe Táctico de Ciberseguridad — Ojo F3nix`,
    ``,
    `- **Objetivo:** \`${asset.target}\` (${asset.label})`,
    `- **Dirección IP:** \`${asset.ip_address}\``,
    `- **Ubicación:** ${asset.city}, ${asset.country_code} (${asset.lat.toFixed(4)}, ${asset.lon.toFixed(4)})`,
    `- **Organización / ASN:** ${asset.org}${asset.asn ? ` (${asset.asn})` : ''}`,
    `- **Nivel de Riesgo:** **${riskLabelEs(asset.risk_level)}**`,
    `- **Fecha del informe:** ${nowStr}`,
    ``,
    `## 1. Reputación y Vulnerabilidades Explotadas (CISA KEV)`,
    `- **Listas de bloqueo (Blocklist.de / abuse.ch):** ${
      asset.reputation?.listed
        ? `⚠️ REPORTADA (${asset.reputation.sources.join(', ')})`
        : '✅ Sin reportes activos en listas negras consultadas'
    }`,
    `- **CVEs en catálogo CISA KEV (explotados activamente):** ${
      asset.reputation?.kevCves?.length
        ? `🚨 ${asset.reputation.kevCves.join(', ')}`
        : '0 coincidencias en CISA KEV'
    }`,
    ``,
    `## 2. Puertos Abiertos (${asset.open_ports.length})`,
    asset.open_ports.length > 0 ? asset.open_ports.map((p) => `- \`${p}/tcp\``).join('\n') : '- Sin puertos expuestos indexados.',
    ``,
    `## 3. Vulnerabilidades / CVEs Detectados (${asset.cves.length})`,
    asset.cves.length > 0 ? asset.cves.map((c) => `- \`${c}\` — https://nvd.nist.gov/vuln/detail/${c}`).join('\n') : '- 0 CVEs detectados.',
    ``,
    `## 4. Software / CPEs y Servicios`,
    ...(asset.cpes.length > 0 ? asset.cpes.map((c) => `- \`${c}\``) : ['- Sin CPEs indexados.']),
    ...(asset.services?.length
      ? asset.services.map((s) => `- \`${s.port}/${s.protocol}\` — ${s.name} ${s.product || ''} ${s.version || ''}`)
      : []),
    ``,
    `## 5. Seguridad DNS, HTTP y Certificado TLS`,
    asset.dns_security
      ? `- **DNS:** SPF ${asset.dns_security.spf ? 'Sí' : 'No'} · DMARC ${asset.dns_security.dmarc ? 'Sí' : 'No'} · MX (${asset.dns_security.mx.length}) · NS (${asset.dns_security.ns.length})`
      : `- **DNS:** No aplica / sin datos.`,
    asset.http_headers
      ? `- **Cabeceras HTTP:** Servidor \`${asset.http_headers.server || 'N/D'}\` · HSTS ${asset.http_headers.hsts ? 'Sí' : 'No'} · CSP ${asset.http_headers.csp ? 'Sí' : 'No'} · XFO ${asset.http_headers.xfo ? 'Sí' : 'No'} · XCTO ${asset.http_headers.xcto ? 'Sí' : 'No'}`
      : `- **Cabeceras HTTP:** Sin datos.`,
    asset.ssl_expires_at
      ? `- **TLS/SSL:** Vence ${new Date(asset.ssl_expires_at).toLocaleDateString('es-AR')} · Emisor: ${asset.ssl_issuer || 'N/D'}`
      : `- **TLS/SSL:** Sin certificado consultado.`,
    ``,
    `---`,
    `*Generado localmente por Ojo F3nix (análisis 100% pasivo y gratuito).*`,
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `informe-ojo-f3nix-${asset.target.replace(/[^a-zA-Z0-9.-]/g, '_')}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatLaunchCountdownEs(netIso: string): string {
  const diffMs = new Date(netIso).getTime() - Date.now();
  if (!Number.isFinite(diffMs)) return 'Fecha por confirmar';
  if (diffMs <= 0) return 'Ventana activa / recientemente lanzado';
  const totalMin = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `Faltan ${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `Faltan ${hours}h ${mins}m`;
  return `Faltan ${mins} min`;
}

export function InspectorPanel({
  selected,
  pinnedCameraIds,
  isScanning,
  pauseEmbeds = false,
  trackTarget,
  onClose,
  onFlyTo,
  onCorrelate,
  onRescanAsset,
  onMapSubdomains,
  onDeleteAsset,
  onDeleteNote,
  onAuditIp,
  onTogglePinCamera,
  onOpenEdgeAi,
  onToggleTrack,
  onOpenWeather7d,
}: InspectorPanelProps) {
  const [activeCve, setActiveCve] = useState<CveDetail | null>(null);
  const [loadingCveId, setLoadingCveId] = useState<string | null>(null);
  const [shipMarine, setShipMarine] = useState<MarineConditions | null>(null);

  useEffect(() => {
    setActiveCve(null);
    setLoadingCveId(null);
    setShipMarine(null);
    if (selected?.kind === 'ship') {
      let alive = true;
      fetchMarinePoint(selected.data.lat, selected.data.lon).then((m) => {
        if (alive) setShipMarine(m);
      });
      return () => {
        alive = false;
      };
    }
  }, [selected]);

  if (!selected) return null;

  async function handleInspectCve(cveId: string) {
    if (activeCve?.id === cveId) {
      setActiveCve(null);
      return;
    }
    setLoadingCveId(cveId);
    const detail = await fetchCveDetail(cveId);
    setActiveCve(detail);
    setLoadingCveId(null);
  }

  return (
    <aside className="w-full md:w-[340px] max-w-full md:max-w-[calc(100vw-24px)] max-h-[60vh] md:max-h-[calc(100vh-175px)] flex flex-col rounded-2xl border border-cyan-500/30 bg-[#070d1b]/95 md:bg-[#070d1b]/92 backdrop-blur-md shadow-2xl overflow-hidden text-xs">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-800/90 bg-slate-950/70 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {selected.kind === 'asset' && <ShieldAlert className="w-4 h-4 text-emerald-400 shrink-0" />}
          {selected.kind === 'subdomain' && <GitBranch className="w-4 h-4 text-indigo-400 shrink-0" />}
          {selected.kind === 'camera' && <Video className="w-4 h-4 text-cyan-400 shrink-0" />}
          {selected.kind === 'threat' && <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />}
          {selected.kind === 'outage' && <WifiOff className="w-4 h-4 text-rose-400 shrink-0" />}
          {selected.kind === 'gdelt' && <Newspaper className="w-4 h-4 text-pink-400 shrink-0" />}
          {selected.kind === 'ship' && <Anchor className="w-4 h-4 text-teal-400 shrink-0" />}
          {selected.kind === 'satellite' && <Satellite className="w-4 h-4 text-amber-300 shrink-0" />}
          {selected.kind === 'flight' && <Plane className="w-4 h-4 text-sky-400 shrink-0" />}
          {selected.kind === 'earthquake' && <Activity className="w-4 h-4 text-orange-400 shrink-0" />}
          {selected.kind === 'eonet' && <Flame className="w-4 h-4 text-orange-400 shrink-0" />}
          {selected.kind === 'weather' && <CloudRain className="w-4 h-4 text-sky-300 shrink-0" />}
          {selected.kind === 'cable' && <Cable className="w-4 h-4 text-cyan-300 shrink-0" />}
          {selected.kind === 'landing' && <Server className="w-4 h-4 text-purple-300 shrink-0" />}
          {selected.kind === 'launch' && <Rocket className="w-4 h-4 text-orange-400 shrink-0" />}
          {selected.kind === 'note' && <StickyNote className="w-4 h-4 text-yellow-300 shrink-0" />}
          {selected.kind === 'tor' && <ShieldAlert className="w-4 h-4 text-purple-400 shrink-0" />}
          {selected.kind === 'gpsjam' && <Radio className="w-4 h-4 text-rose-400 shrink-0" />}
          {selected.kind === 'fire' && <Flame className="w-4 h-4 text-orange-400 shrink-0" />}
          {selected.kind === 'sdr' && <Radio className="w-4 h-4 text-teal-300 shrink-0" />}
          <span className="font-mono text-[11px] uppercase tracking-wider font-bold text-slate-200 truncate">
            {selected.kind === 'asset' && 'SHODAN INTERNETDB · ACTIVO'}
            {selected.kind === 'subdomain' && 'SUBDOMINIO · MAPA INFRA'}
            {selected.kind === 'camera' &&
              (selected.data.category === 'own_cctv' ? 'CCTV PROPIO · CONO 3D' : 'CÁMARA PÚBLICA · CONO 3D')}
            {selected.kind === 'threat' && 'AMENAZA CIBER / HONEYPOT'}
            {selected.kind === 'outage' && 'CORTE DE INTERNET · IODA BGP'}
            {selected.kind === 'gdelt' && 'EVENTO GEOPOLÍTICO · OSINT'}
            {selected.kind === 'ship' && 'BUQUE MARÍTIMO · AIS EN VIVO'}
            {selected.kind === 'satellite' && 'SATÉLITE ORBITAL · SGP4'}
            {selected.kind === 'flight' &&
              (selected.data.isMilitary ? 'AERONAVE MILITAR / GOB · ADS-B' : 'AERONAVE ADS-B EN VIVO')}
            {selected.kind === 'earthquake' && 'SISMO USGS EN VIVO'}
            {selected.kind === 'eonet' && 'EVENTO NATURAL · NASA EONET'}
            {selected.kind === 'weather' && 'CLIMA EN VIVO · OPEN-METEO'}
            {selected.kind === 'cable' && 'CABLE SUBMARINO · FIBRA'}
            {selected.kind === 'landing' &&
              (selected.data.kind === 'ixp' ? 'NODO IXP GLOBAL · INTERNET' : 'ESTACIÓN DE CABLE SUBMARINO')}
            {selected.kind === 'launch' && 'LANZAMIENTO ESPACIAL · EN VIVO'}
            {selected.kind === 'note' && 'NOTA TÁCTICA PROPIA'}
            {selected.kind === 'tor' && 'NODO DE SALIDA TOR · EN VIVO'}
            {selected.kind === 'gpsjam' && 'INTERFERENCIA GPS · GPSJAM'}
            {selected.kind === 'fire' && 'FOCO DE CALOR · NASA FIRMS'}
            {selected.kind === 'sdr' && 'RECEPTOR RADIO HF · KIWISDR'}
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="p-3.5 overflow-y-auto space-y-3">
        {/* SHODAN ASSET */}
        {selected.kind === 'asset' && (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white break-all">{selected.data.label}</h3>
                <div className="font-mono text-[11px] text-cyan-300 mt-0.5">
                  {selected.data.ip_address} {selected.data.asn ? `· ${selected.data.asn}` : ''}
                </div>
                <div className="text-[11px] text-slate-400">
                  {selected.data.city}, {selected.data.country_code} · {selected.data.org}
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md border font-mono text-[10px] uppercase font-bold shrink-0 ${riskBadgeClass(
                  selected.data.risk_level,
                )}`}
              >
                {riskLabelEs(selected.data.risk_level)}
              </span>
            </div>

            {/* Reputación IP (Blocklist.de / abuse.ch) + CISA KEV */}
            {selected.data.reputation && (
              <div
                className={`p-2 rounded-xl border text-[11px] space-y-1 ${
                  selected.data.reputation.listed || selected.data.reputation.kevCves.length > 0
                    ? 'bg-rose-950/50 border-rose-500/45 text-rose-200'
                    : 'bg-emerald-950/35 border-emerald-500/30 text-emerald-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span>
                    {selected.data.reputation.listed
                      ? '⚠️ IP Reportada en Listas Negras'
                      : '✓ Reputación IP Limpia (Blocklist / abuse.ch)'}
                  </span>
                </div>
                {selected.data.reputation.sources.length > 0 && (
                  <div className="text-[10px] text-rose-300 font-mono">
                    Fuentes: {selected.data.reputation.sources.join(' · ')}
                  </div>
                )}
                {selected.data.reputation.kevCves.length > 0 && (
                  <div className="text-[10px] font-mono text-rose-100 bg-rose-500/25 border border-rose-400/40 rounded px-2 py-1">
                    🚨 CISA KEV (explotados hoy): {selected.data.reputation.kevCves.join(', ')}
                  </div>
                )}
                {selected.data.reputation.isTorExit && (
                  <div className="text-[10px] font-mono text-purple-100 bg-purple-500/30 border border-purple-400/45 rounded px-2 py-1">
                    🧅 IP identificada como Nodo de Salida activo de la Red Tor
                  </div>
                )}
              </div>
            )}

            {/* Open Ports */}
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                Puertos Abiertos ({selected.data.open_ports.length})
              </div>
              {selected.data.open_ports.length === 0 ? (
                <div className="text-[11px] text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-2.5 py-1.5">
                  Sin puertos expuestos indexados en Shodan InternetDB.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selected.data.open_ports.map((port) => (
                    <span
                      key={port}
                      className={`px-2 py-0.5 rounded font-mono text-[11px] border ${
                        RISKY_PORTS.has(port)
                          ? 'bg-orange-500/20 border-orange-500/45 text-orange-200'
                          : 'bg-slate-900 border-slate-700 text-cyan-300'
                      }`}
                    >
                      {port}/tcp
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* CVEs */}
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                Vulnerabilidades / CVEs ({selected.data.cves.length})
              </div>
              {selected.data.cves.length === 0 ? (
                <div className="text-[11px] text-emerald-300">0 CVEs detectados por Shodan InternetDB.</div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {selected.data.cves.map((cve) => (
                      <button
                        key={cve}
                        type="button"
                        onClick={() => handleInspectCve(cve)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] cursor-pointer transition ${
                          activeCve?.id === cve
                            ? 'bg-rose-500/40 border-rose-300 text-white'
                            : 'bg-rose-500/20 border-rose-500/45 text-rose-200 hover:bg-rose-500/30'
                        }`}
                        title="Clic para ver puntaje CVSS y resumen real (NVD/CIRCL)"
                      >
                        {loadingCveId === cve ? '...' : cve}
                      </button>
                    ))}
                  </div>
                  {activeCve && (
                    <div className="p-2.5 rounded-xl bg-rose-950/55 border border-rose-500/45 space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-rose-200">{activeCve.id}</span>
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/30 border border-rose-400/50 font-mono text-[10px] font-bold text-white">
                          CVSS {activeCve.cvss !== null ? activeCve.cvss.toFixed(1) : 'N/A'} · {activeCve.severity}
                        </span>
                      </div>
                      <p className="text-slate-200 leading-relaxed max-h-28 overflow-y-auto">{activeCve.summary}</p>
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>Fuente: {activeCve.source}</span>
                        <a
                          href={`https://nvd.nist.gov/vuln/detail/${encodeURIComponent(activeCve.id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-rose-300 hover:text-white underline"
                        >
                          Ver en NVD <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* CPEs / Software + Tags + Nmap Services */}
            {(selected.data.cpes.length > 0 ||
              selected.data.tags.length > 0 ||
              selected.data.os_guess ||
              (selected.data.services && selected.data.services.length > 0)) && (
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                  Software / CPEs &amp; Servicios
                </div>
                {selected.data.os_guess && (
                  <div className="text-[11px] font-mono text-purple-200 bg-purple-500/15 border border-purple-400/35 rounded-lg px-2 py-1">
                    SO (Nmap XML): {selected.data.os_guess}
                  </div>
                )}
                {selected.data.services && selected.data.services.length > 0 && (
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {selected.data.services.map((s) => (
                      <div
                        key={`${s.protocol}-${s.port}`}
                        className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-900/85 border border-slate-800 font-mono text-[10px]"
                      >
                        <span className="text-cyan-300">
                          {s.port}/{s.protocol.toLowerCase()}
                        </span>
                        <span className="text-slate-200 truncate">
                          {s.name}
                          {s.product ? ` · ${s.product}` : ''}
                          {s.version ? ` ${s.version}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {(selected.data.cpes.length > 0 || selected.data.tags.length > 0) && (
                  <div className="flex flex-wrap gap-1">
                    {selected.data.cpes.slice(0, 8).map((cpe) => (
                      <span
                        key={cpe}
                        title={cpe}
                        className="px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-400/35 font-mono text-[10px] text-indigo-200"
                      >
                        {formatCpeLabel(cpe)}
                      </span>
                    ))}
                    {selected.data.tags.slice(0, 6).map((tag) => (
                      <span
                        key={tag}
                        className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[10px] text-slate-300"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* RDAP + DNS Security + HTTP Security Headers */}
            {(selected.data.rdap || selected.data.dns_security || selected.data.http_headers) && (
              <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2 text-[11px]">
                {selected.data.rdap && (selected.data.rdap.cidr || selected.data.rdap.name) && (
                  <div className="space-y-0.5">
                    <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">RDAP / Bloque IP</div>
                    <div className="font-mono text-[10px] text-slate-200">
                      {selected.data.rdap.cidr || selected.data.rdap.handle}
                      {selected.data.rdap.name ? ` · ${selected.data.rdap.name}` : ''}
                    </div>
                  </div>
                )}

                {selected.data.dns_security && (
                  <div className="space-y-1">
                    <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">Seguridad DNS (DoH)</div>
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                      <span
                        className={`px-1.5 py-0.5 rounded border ${
                          selected.data.dns_security.spf
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        }`}
                      >
                        SPF {selected.data.dns_security.spf ? '✓' : '✗'}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded border ${
                          selected.data.dns_security.dmarc
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        }`}
                      >
                        DMARC {selected.data.dns_security.dmarc ? '✓' : '✗'}
                      </span>
                      {selected.data.dns_security.mx.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-300">
                          MX ({selected.data.dns_security.mx.length})
                        </span>
                      )}
                      {selected.data.dns_security.ns.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-300">
                          NS ({selected.data.dns_security.ns.length})
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {selected.data.http_headers && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                      <span>Headers HTTP</span>
                      {selected.data.http_headers.server && (
                        <span className="font-mono text-cyan-300 normal-case truncate max-w-[160px]">
                          {selected.data.http_headers.server}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                      {(
                        [
                          ['HSTS', selected.data.http_headers.hsts],
                          ['CSP', selected.data.http_headers.csp],
                          ['XFO', selected.data.http_headers.xfo],
                          ['XCTO', selected.data.http_headers.xcto],
                        ] as const
                      ).map(([lbl, ok]) => (
                        <span
                          key={lbl}
                          className={`px-1.5 py-0.5 rounded border ${
                            ok
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-slate-950 border-slate-700 text-slate-500'
                          }`}
                        >
                          {lbl} {ok ? '✓' : '✗'}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SSL + Hostnames */}
            {(selected.data.ssl_expires_at || selected.data.hostnames.length > 0) && (
              <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-1 text-[11px]">
                {selected.data.ssl_expires_at && (() => {
                  const exp = new Date(selected.data.ssl_expires_at);
                  const daysLeft = Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                  return (
                    <>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Certificado TLS</span>
                        <span className={`font-mono ${daysLeft < 15 ? 'text-rose-300' : 'text-emerald-300'}`}>
                          {exp.toLocaleDateString('es-AR')} ({daysLeft}d)
                        </span>
                      </div>
                      {selected.data.ssl_issuer && (
                        <div className="text-slate-400 truncate">
                          Emisor: <span className="text-slate-200">{selected.data.ssl_issuer}</span>
                        </div>
                      )}
                    </>
                  );
                })()}
                {selected.data.hostnames.length > 0 && (
                  <div className="text-slate-300 truncate">
                    <span className="text-slate-400">PTR: </span>
                    <span className="font-mono">{selected.data.hostnames.slice(0, 2).join(', ')}</span>
                  </div>
                )}
              </div>
            )}

            {/* Historial / Diff ("Antes vs Ahora") */}
            {selected.data.history && selected.data.history.length > 0 && (
              <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-1 text-[11px]">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span className="inline-flex items-center gap-1 font-semibold uppercase">
                    <History className="w-3 h-3 text-cyan-400" />
                    Historial ({selected.data.history.length} snapshots)
                  </span>
                  <span className="font-mono">
                    {new Date(selected.data.last_scanned_at).toLocaleTimeString('es-AR')}
                  </span>
                </div>
                {selected.data.last_diff ? (
                  <div className="font-mono text-[10px] space-y-0.5">
                    {selected.data.last_diff.addedPorts.length === 0 &&
                    selected.data.last_diff.removedPorts.length === 0 &&
                    selected.data.last_diff.addedCves.length === 0 ? (
                      <div className="text-emerald-300">Sin cambios respecto al snapshot anterior.</div>
                    ) : (
                      <>
                        {selected.data.last_diff.addedPorts.length > 0 && (
                          <div className="text-orange-300">
                            + Puertos nuevos: {selected.data.last_diff.addedPorts.join(', ')}
                          </div>
                        )}
                        {selected.data.last_diff.removedPorts.length > 0 && (
                          <div className="text-emerald-300">
                            - Puertos cerrados: {selected.data.last_diff.removedPorts.join(', ')}
                          </div>
                        )}
                        {selected.data.last_diff.addedCves.length > 0 && (
                          <div className="text-rose-300">
                            + CVEs nuevos: {selected.data.last_diff.addedCves.join(', ')}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="text-[10px] text-slate-400">Re-escaneá para comparar cambios antes vs ahora.</div>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => onRescanAsset(selected.data)}
                disabled={isScanning}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30 font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                Re-escanear
              </button>
              <button
                onClick={() => onCorrelate(selected.data.target, selected.data.lat, selected.data.lon, 250)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 hover:border-cyan-400/50 font-semibold cursor-pointer"
              >
                <Radar className="w-3.5 h-3.5 text-cyan-400" />
                Correlacionar
              </button>
              {!/^\d+\.\d+\.\d+\.\d+$/.test(selected.data.target) && (
                <button
                  onClick={() => onMapSubdomains(selected.data.target)}
                  disabled={isScanning}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-500/20 border border-indigo-400/45 text-indigo-200 hover:bg-indigo-500/30 font-semibold cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  Mapear Subdominios en Globo 3D
                </button>
              )}
              <button
                onClick={() => downloadAssetReportMd(selected.data)}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25 font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar Informe Táctico (.md)
              </button>
              <button
                onClick={() => onFlyTo(selected.data.lat, selected.data.lon, 140_000)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Enfocar 3D
              </button>
              <button
                onClick={() => onDeleteAsset(selected.data.id)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 hover:bg-rose-500/25 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Quitar
              </button>
            </div>
          </>
        )}

        {/* SUBDOMAIN NODE */}
        {selected.kind === 'subdomain' && (
          <>
            <div>
              <h3 className="text-sm font-bold font-mono text-indigo-200 break-all">{selected.data.subdomain}</h3>
              <div className="text-[11px] text-slate-400">
                Raíz: {selected.data.rootDomain} · IP {selected.data.ip}
              </div>
              <div className="text-[11px] text-slate-400">
                {selected.data.city}, {selected.data.country_code} · {selected.data.org}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onAuditIp(selected.data.subdomain)}
                disabled={isScanning}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Auditar Shodan
              </button>
              <button
                onClick={() => onFlyTo(selected.data.lat, selected.data.lon, 140_000)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Enfocar 3D
              </button>
            </div>
          </>
        )}

        {/* CAMERA */}
        {selected.kind === 'camera' && (
          <>
            <div>
              <h3 className="text-sm font-bold text-white">{selected.data.name}</h3>
              <div className="text-[11px] text-slate-400">
                {selected.data.city}, {selected.data.country} · Protocolo {selected.data.stream_type.toUpperCase()}
              </div>
            </div>

            <div className="rounded-xl overflow-hidden border border-slate-700/80 bg-black">
              {pauseEmbeds ? (
                <div className="h-44 flex items-center justify-center text-[11px] text-slate-400 bg-slate-950 px-4 text-center">
                  Vista previa pausada mientras el modal está abierto
                </div>
              ) : (
                <CameraPlayer cam={selected.data} heightClass="h-44" />
              )}
            </div>

            {selected.data.stream_type === 'youtube' && (() => {
              const m = selected.data.stream_url.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
              if (!m) return null;
              return (
                <a
                  href={`https://www.youtube.com/watch?v=${m[1]}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300 hover:text-cyan-200 underline"
                >
                  Abrir transmisión directa en YouTube
                  <ExternalLink className="w-3 h-3" />
                </a>
              );
            })()}

            <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800">
                <div className="text-[9px] text-slate-400">AZIMUT</div>
                <div className="text-cyan-300 font-bold">{selected.data.heading_deg}°</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800">
                <div className="text-[9px] text-slate-400">FOV 3D</div>
                <div className="text-cyan-300 font-bold">{selected.data.fov_deg}°</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800">
                <div className="text-[9px] text-slate-400">ALCANCE</div>
                <div className="text-cyan-300 font-bold">{(selected.data.range_m / 1000).toFixed(1)} km</div>
              </div>
            </div>

            {selected.data.description && (
              <p className="text-[11px] text-slate-400 leading-relaxed">{selected.data.description}</p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onTogglePinCamera(selected.data.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  pinnedCameraIds.includes(selected.data.id)
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-cyan-400/50'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
                {pinnedCameraIds.includes(selected.data.id) ? 'En Ops Wall' : 'Fijar Ops Wall'}
              </button>
              <button
                onClick={() => onOpenEdgeAi(selected.data)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30 font-semibold cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5" />
                IA Edge (TF.js)
              </button>
              <button
                onClick={() => onFlyTo(selected.data.lat, selected.data.lon, 6500)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Zoom Cono 3D
              </button>
              <button
                onClick={() => onCorrelate(selected.data.name, selected.data.lat, selected.data.lon, 150)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Radar className="w-3.5 h-3.5 text-cyan-400" />
                Correlacionar
              </button>
            </div>
          </>
        )}

        {/* CYBER THREAT */}
        {selected.kind === 'threat' && (
          <>
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold font-mono text-rose-300">{selected.data.source_ip}</h3>
                <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-200 font-mono text-[10px] uppercase">
                  {selected.data.live_feed ? 'LIVE FEED' : 'DEMO HONEYPOT'}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Origen: {selected.data.source_city || 'ASN'} ({selected.data.source_country}) · Puerto{' '}
                {selected.data.dest_port}/{selected.data.protocol}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-slate-200 leading-relaxed">
              {selected.data.payload_summary}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onAuditIp(selected.data.source_ip)}
                disabled={isScanning}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-500/30 font-semibold cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Auditar en Shodan
              </button>
              <button
                onClick={() => onFlyTo(selected.data.source_lat, selected.data.source_lon, 1_500_000)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Ver Origen
              </button>
            </div>
          </>
        )}

        {/* SATELLITE */}
        {selected.kind === 'satellite' && (
          <>
            <div>
              <h3 className="text-sm font-bold text-amber-200">{selected.data.name}</h3>
              <div className="font-mono text-[11px] text-slate-400">NORAD ID #{selected.data.noradId}</div>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono">
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">ALTITUD ORBITAL</div>
                <div className="text-sm font-bold text-amber-300">{Math.round(selected.data.altKm)} km</div>
              </div>
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">VELOCIDAD</div>
                <div className="text-sm font-bold text-cyan-300">{selected.data.velocityKmS.toFixed(2)} km/s</div>
              </div>
            </div>
            <div className="font-mono text-[11px] text-slate-300 bg-slate-900/70 p-2 rounded-lg border border-slate-800">
              SUB-SAT: {selected.data.lat.toFixed(3)}°, {selected.data.lon.toFixed(3)}°
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  const isTracking = trackTarget?.kind === 'satellite' && trackTarget.id === selected.data.id;
                  onToggleTrack(
                    isTracking ? null : { kind: 'satellite', id: selected.data.id, label: selected.data.name },
                  );
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  trackTarget?.kind === 'satellite' && trackTarget.id === selected.data.id
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-amber-500/20 border-amber-400/40 text-amber-200 hover:bg-amber-500/30'
                }`}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                {trackTarget?.kind === 'satellite' && trackTarget.id === selected.data.id
                  ? 'Soltar Lock'
                  : 'Seguir en 3D'}
              </button>
              <button
                onClick={() => onFlyTo(selected.data.lat, selected.data.lon, selected.data.altKm * 1000 + 2_200_000)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Volar
              </button>
            </div>
          </>
        )}

        {/* FLIGHT */}
        {selected.kind === 'flight' && (
          <>
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-sm font-bold font-mono ${selected.data.isMilitary ? 'text-amber-300' : 'text-sky-300'}`}>
                  {selected.data.callsign || 'N/A'}
                </h3>
                {selected.data.isMilitary && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 font-mono text-[9px] font-bold text-amber-200">
                    MIL / GOB
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                ICAO {selected.data.hex.toUpperCase()} · {selected.data.aircraft_type} · {selected.data.source}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">ALTITUD</div>
                <div className="text-sky-300 font-bold">{selected.data.alt_ft.toLocaleString()} ft</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">VELOCIDAD</div>
                <div className="text-sky-300 font-bold">{selected.data.speed_kt} kt</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">RUMBO</div>
                <div className="text-sky-300 font-bold">{Math.round(selected.data.heading)}°</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  const isTracking = trackTarget?.kind === 'flight' && trackTarget.id === selected.data.hex;
                  onToggleTrack(
                    isTracking
                      ? null
                      : {
                          kind: 'flight',
                          id: selected.data.hex,
                          label: selected.data.callsign || selected.data.hex,
                          isMilitary: selected.data.isMilitary,
                        },
                  );
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  trackTarget?.kind === 'flight' && trackTarget.id === selected.data.hex
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-sky-500/20 border-sky-400/40 text-sky-200 hover:bg-sky-500/30'
                }`}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                {trackTarget?.kind === 'flight' && trackTarget.id === selected.data.hex ? 'Soltar Lock' : 'Seguir en 3D'}
              </button>
              <button
                onClick={() => onFlyTo(selected.data.lat, selected.data.lon, 65_000)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Enfocar
              </button>
            </div>
          </>
        )}

        {/* INTERNET OUTAGE (IODA) */}
        {selected.kind === 'outage' && (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">{selected.data.entityName}</h3>
                <div className="text-[11px] font-mono text-rose-300">
                  Fuente IODA: {selected.data.datasource.toUpperCase()} · {selected.data.countryCode}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/45 text-rose-200 font-mono text-[10px] uppercase font-bold">
                {selected.data.level === 'critical' ? 'CRÍTICA' : 'ADVERTENCIA'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 bg-slate-900/75 p-2.5 rounded-lg border border-slate-800">
              {selected.data.summary}
            </p>
            <button
              onClick={() => onCorrelate(`IODA ${selected.data.entityName}`, selected.data.lat, selected.data.lon, 400)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
            >
              <Radar className="w-3.5 h-3.5" />
              Correlacionar Cables, Sismos y Cámaras
            </button>
          </>
        )}

        {/* GDELT / WORLD GEOPOLITICAL NEWS */}
        {selected.kind === 'gdelt' && (
          <>
            <div>
              <div className="text-[10px] font-mono uppercase text-pink-300">
                {selected.data.locationName} · {selected.data.domain}
              </div>
              <h3 className="text-sm font-bold text-white mt-0.5 leading-snug">{selected.data.title}</h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onCorrelate(selected.data.locationName, selected.data.lat, selected.data.lon, 350)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
              >
                <Radar className="w-3.5 h-3.5" />
                Ver Zona/Cams
              </button>
              <a
                href={selected.data.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-pink-500/15 border border-pink-400/40 text-pink-200 hover:bg-pink-500/25 font-semibold"
              >
                Leer Noticia <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </>
        )}

        {/* SHIP AIS */}
        {selected.kind === 'ship' && (
          <>
            <div>
              <h3 className="text-sm font-bold text-teal-200">{selected.data.name}</h3>
              <div className="font-mono text-[11px] text-slate-400">
                MMSI {selected.data.mmsi} · {selected.data.shipType}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">VELOCIDAD</div>
                <div className="text-teal-300 font-bold">{selected.data.speedKt} kt</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">RUMBO</div>
                <div className="text-teal-300 font-bold">{Math.round(selected.data.heading)}°</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">DESTINO</div>
                <div className="text-teal-200 font-bold truncate">{selected.data.destination || 'N/A'}</div>
              </div>
            </div>
            {shipMarine && (
              <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                <div className="p-2 rounded-lg bg-cyan-950/35 border border-cyan-500/30">
                  <div className="text-[9px] text-cyan-300">🌊 OLAS / OLEAJE</div>
                  <div className="text-white font-bold">
                    {shipMarine.waveHeightM !== null ? `${shipMarine.waveHeightM} m` : 'N/D'}
                    {shipMarine.wavePeriodS !== null ? ` · ${shipMarine.wavePeriodS}s` : ''}
                    {shipMarine.waveDir ? ` ${shipMarine.waveDir}` : ''}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-cyan-950/35 border border-cyan-500/30">
                  <div className="text-[9px] text-cyan-300">🌡️ TEMP. DEL MAR</div>
                  <div className="text-white font-bold">
                    {shipMarine.seaTempC !== null ? `${shipMarine.seaTempC}°C` : 'N/D'}
                  </div>
                </div>
              </div>
            )}
            <button
              onClick={() => onCorrelate(`Buque ${selected.data.name}`, selected.data.lat, selected.data.lon, 150)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-500/20 border border-teal-400/45 text-teal-200 font-semibold cursor-pointer"
            >
              <Radar className="w-3.5 h-3.5" />
              Correlacionar con Cables / Costa
            </button>
          </>
        )}

        {/* EARTHQUAKE */}
        {selected.kind === 'earthquake' && (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">{selected.data.place}</h3>
                <div className="text-[11px] text-slate-400">
                  {new Date(selected.data.time).toLocaleString('es-AR')}
                </div>
              </div>
              <span className="px-2 py-1 rounded-lg bg-orange-500/20 border border-orange-400/50 text-orange-200 font-mono font-bold">
                M {selected.data.magnitude.toFixed(1)}
              </span>
            </div>
            <div className="font-mono text-[11px] text-slate-300 bg-slate-900/75 p-2.5 rounded-lg border border-slate-800">
              Profundidad: {selected.data.depthKm.toFixed(1)} km · Coord: {selected.data.lat.toFixed(2)},{' '}
              {selected.data.lon.toFixed(2)}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onCorrelate(`Sismo M${selected.data.magnitude.toFixed(1)}`, selected.data.lat, selected.data.lon, 350)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
              >
                <Radar className="w-3.5 h-3.5" />
                Correlacionar
              </button>
              <a
                href={selected.data.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800"
              >
                Reporte USGS
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </>
        )}

        {/* NASA EONET */}
        {selected.kind === 'eonet' && (
          <>
            <div>
              <h3 className="text-sm font-bold text-white">{selected.data.title}</h3>
              <div className="text-[11px] text-orange-300 font-mono mt-0.5">{selected.data.category}</div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onCorrelate(selected.data.title, selected.data.lat, selected.data.lon, 300)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
              >
                <Radar className="w-3.5 h-3.5" />
                Correlacionar
              </button>
              {selected.data.link && (
                <a
                  href={selected.data.link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800"
                >
                  Fuente NASA
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </>
        )}

        {/* WEATHER STATION */}
        {selected.kind === 'weather' && (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">
                  {selected.data.emoji} {selected.data.city}
                </h3>
                <div className="text-[11px] text-sky-300">
                  {selected.data.country} · {selected.data.conditionEs}
                </div>
              </div>
              <div className="text-right font-mono">
                <div className="text-xl font-bold text-cyan-200">{selected.data.tempC.toFixed(1)}°C</div>
                <div className="text-[10px] text-slate-400">ST {selected.data.feelsLikeC.toFixed(1)}°C</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">VIENTO</div>
                <div className="text-sky-200 font-bold">
                  {selected.data.windKmh} km/h {selected.data.windDir}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">HUMEDAD</div>
                <div className="text-sky-200 font-bold">{selected.data.humidity}%</div>
              </div>
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">NUBOSIDAD / LLUVIA</div>
                <div className="text-sky-200 font-bold">
                  {selected.data.cloudCover}% · {selected.data.precipitationMm} mm
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">PRESIÓN</div>
                <div className="text-sky-200 font-bold">{selected.data.pressureHpa} hPa</div>
              </div>
              {typeof selected.data.aqi === 'number' && (
                <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-[9px] text-slate-400">CALIDAD AIRE (AQI)</div>
                  <div
                    className={`font-bold ${
                      selected.data.aqi > 60
                        ? 'text-rose-300'
                        : selected.data.aqi > 40
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                    }`}
                  >
                    {selected.data.aqi} · {selected.data.aqiLabelEs || 'Normal'}
                  </div>
                </div>
              )}
              {(typeof selected.data.pm25 === 'number' || typeof selected.data.uvIndex === 'number') && (
                <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-[9px] text-slate-400">PM2.5 / ÍNDICE UV</div>
                  <div className="text-sky-200 font-bold">
                    {typeof selected.data.pm25 === 'number' ? `${selected.data.pm25} µg` : 'N/D'} · UV{' '}
                    {typeof selected.data.uvIndex === 'number' ? selected.data.uvIndex : 'N/D'}
                  </div>
                </div>
              )}
              {(selected.data.sunrise || selected.data.sunset) && (
                <div className="col-span-2 p-2 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                  <span className="text-[10px] text-amber-200">☀️ Amanecer {selected.data.sunrise || '--:--'}</span>
                  <span className="text-[10px] text-indigo-300">🌙 Atardecer {selected.data.sunset || '--:--'}</span>
                </div>
              )}
              {selected.data.marine && (
                <>
                  <div className="p-2 rounded-lg bg-cyan-950/40 border border-cyan-500/30">
                    <div className="text-[9px] text-cyan-300">🌊 OLAS / OLEAJE</div>
                    <div className="text-white font-bold">
                      {selected.data.marine.waveHeightM !== null ? `${selected.data.marine.waveHeightM} m` : 'N/D'}
                      {selected.data.marine.wavePeriodS !== null ? ` · ${selected.data.marine.wavePeriodS}s` : ''}
                      {selected.data.marine.waveDir ? ` ${selected.data.marine.waveDir}` : ''}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-cyan-950/40 border border-cyan-500/30">
                    <div className="text-[9px] text-cyan-300">🌡️ TEMP. DEL MAR</div>
                    <div className="text-white font-bold">
                      {selected.data.marine.seaTempC !== null ? `${selected.data.marine.seaTempC}°C` : 'N/D'}
                    </div>
                  </div>
                </>
              )}
            </div>
            {selected.data.rainAlertEs && (
              <div className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-400/35 text-sky-200 text-[10.5px]">
                {selected.data.rainAlertEs}
              </div>
            )}
            {selected.data.hourlyForecast && selected.data.hourlyForecast.length > 0 && (
              <div className="grid grid-cols-6 gap-1 text-center font-mono text-[9.5px]">
                {selected.data.hourlyForecast.filter((_, i) => i % 2 === 0).slice(0, 6).map((h) => (
                  <div key={h.hour} className="p-1 rounded bg-slate-900 border border-slate-800">
                    <div className="text-slate-400">{h.hour}</div>
                    <div>{h.emoji}</div>
                    <div className="text-white font-bold">{h.tempC}°</div>
                    <div className="text-sky-300">{h.rainProb}%</div>
                  </div>
                ))}
              </div>
            )}
            {onOpenWeather7d && (
              <button
                type="button"
                onClick={() =>
                  onOpenWeather7d(
                    selected.data.city,
                    selected.data.country || 'Mundo',
                    selected.data.lat,
                    selected.data.lon,
                  )
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-100 font-bold cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-sky-300" />
                Ver Pronóstico 7 Días + 24 hs
              </button>
            )}
            <button
              onClick={() => onCorrelate(`Clima ${selected.data.city}`, selected.data.lat, selected.data.lon, 150)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
            >
              <Radar className="w-3.5 h-3.5" />
              Ver Cámaras y Vuelos en esta Zona
            </button>
          </>
        )}

        {/* SUBMARINE CABLE */}
        {selected.kind === 'cable' && (
          <>
            <div>
              <h3 className="text-sm font-bold text-cyan-200">{selected.data.name}</h3>
              <div className="text-[11px] text-slate-400 font-mono">
                TeleGeography Global Backbone · {selected.data.lines.length} segmento(s)
              </div>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Infraestructura crítica submarina de fibra óptica. Podés cruzar su traza con sismos USGS en vivo para
              evaluar riesgo de latencia o cortes BGP regionales.
            </p>
          </>
        )}

        {/* LANDING POINT / IXP */}
        {selected.kind === 'landing' && (
          <>
            <div>
              <span
                className={`inline-block px-2 py-0.5 rounded font-mono text-[9px] uppercase font-bold mb-1 border ${
                  selected.data.kind === 'ixp'
                    ? 'bg-purple-500/20 border-purple-400/45 text-purple-200'
                    : 'bg-teal-500/20 border-teal-400/45 text-teal-200'
                }`}
              >
                {selected.data.kind === 'ixp' ? 'Punto de Intercambio (IXP)' : 'Estación de Amarre Submarino'}
              </span>
              <h3 className="text-sm font-bold text-white">{selected.data.name}</h3>
              <div className="text-[11px] text-slate-400">{selected.data.country}</div>
            </div>
            <p className="text-[11px] text-slate-300 bg-slate-900/75 p-2.5 rounded-lg border border-slate-800 leading-relaxed">
              {selected.data.detail}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onCorrelate(selected.data.name, selected.data.lat, selected.data.lon, 250)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
              >
                <Radar className="w-3.5 h-3.5" />
                Correlacionar
              </button>
              <button
                onClick={() => onFlyTo(selected.data.lat, selected.data.lon, 120_000)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Enfocar 3D
              </button>
            </div>
          </>
        )}

        {/* ROCKET LAUNCH */}
        {selected.kind === 'launch' && (
          <>
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-orange-500/20 border border-orange-400/45 text-orange-200 font-mono text-[9px] uppercase font-bold">
                  {selected.data.statusEs}
                </span>
                <span className="font-mono text-[10px] text-amber-300 font-bold">
                  {formatLaunchCountdownEs(selected.data.net)}
                </span>
              </div>
              <h3 className="text-sm font-bold text-white mt-1.5">{selected.data.name}</h3>
              <div className="text-[11px] text-slate-400">
                {selected.data.provider} · {selected.data.locationName}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1 text-[11px]">
              <div className="text-slate-300">
                <span className="text-slate-400">Base: </span>
                {selected.data.padName} ({selected.data.locationName})
              </div>
              <div className="text-slate-300 font-mono text-[10px]">
                Fecha/Hora: {new Date(selected.data.net).toLocaleString('es-AR')}
              </div>
              {selected.data.missionSummary && (
                <p className="text-slate-300 pt-1 leading-relaxed">{selected.data.missionSummary}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onFlyTo(selected.data.lat, selected.data.lon, 95_000)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-orange-500/20 border border-orange-400/45 text-orange-200 font-semibold cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Ver Plataforma
              </button>
              {selected.data.url && (
                <a
                  href={selected.data.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800"
                >
                  Ficha Oficial <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </>
        )}

        {/* CUSTOM TACTICAL NOTE */}
        {selected.kind === 'note' && (
          <>
            <div>
              <h3 className="text-sm font-bold text-yellow-200">{selected.data.title}</h3>
              <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                {selected.data.lat.toFixed(4)}°, {selected.data.lon.toFixed(4)}° ·{' '}
                {new Date(selected.data.createdAt).toLocaleString('es-AR')}
              </div>
            </div>
            {selected.data.note && (
              <p className="text-[11px] text-slate-200 bg-slate-900/80 p-2.5 rounded-lg border border-slate-800 leading-relaxed whitespace-pre-wrap">
                {selected.data.note}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onCorrelate(selected.data.title, selected.data.lat, selected.data.lon, 150)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
              >
                <Radar className="w-3.5 h-3.5" />
                Correlacionar
              </button>
              {onDeleteNote && (
                <button
                  onClick={() => {
                    onDeleteNote(selected.data.id);
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Borrar Nota
                </button>
              )}
            </div>
          </>
        )}

        {/* TOR EXIT NODE */}
        {selected.kind === 'tor' && (
          <>
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-purple-200">🧅 {selected.data.nickname}</h3>
                <span className="px-2 py-0.5 rounded bg-purple-500/20 border border-purple-400/45 font-mono text-[10px] text-purple-200 font-bold">
                  {selected.data.bandwidthMbps} Mbps
                </span>
              </div>
              <div className="font-mono text-[11px] text-cyan-300 mt-0.5">{selected.data.ip}</div>
              <div className="text-[11px] text-slate-400">
                {selected.data.country} ({selected.data.countryCode}) · {selected.data.asName}
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {selected.data.flags.slice(0, 6).map((fl) => (
                <span
                  key={fl}
                  className="px-1.5 py-0.5 rounded bg-purple-950/70 border border-purple-500/40 font-mono text-[10px] text-purple-200"
                >
                  {fl}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onAuditIp(selected.data.ip)}
                disabled={isScanning}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Auditar Shodan
              </button>
              <button
                onClick={() => onFlyTo(selected.data.lat, selected.data.lon, 180_000)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Enfocar 3D
              </button>
            </div>
          </>
        )}

        {/* GPS JAMMING ZONE */}
        {selected.kind === 'gpsjam' && (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">Zona de Interferencia GPS</h3>
                <div className="font-mono text-[10px] text-slate-400">
                  Celda H3 {selected.data.hex} · Registro {selected.data.date}
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase ${
                  selected.data.level === 'high'
                    ? 'bg-rose-500/25 border-rose-500/50 text-rose-200'
                    : 'bg-amber-500/25 border-amber-500/50 text-amber-200'
                }`}
              >
                {selected.data.level === 'high' ? 'ALTA' : 'MEDIA'} ({selected.data.ratio}%)
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-center">
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">SEÑAL DEGRADADA</div>
                <div className="text-sm font-bold text-rose-300">{selected.data.badAircraft} vuelos</div>
              </div>
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">SEÑAL NORMAL</div>
                <div className="text-sm font-bold text-emerald-300">{selected.data.goodAircraft} vuelos</div>
              </div>
            </div>
            <p className="text-[11px] text-slate-300 bg-slate-900/75 p-2.5 rounded-lg border border-slate-800 leading-relaxed">
              Porcentaje de aeronaves ADS-B que reportaron baja integridad de navegación (NIC/NACp) en este hexágono,
              indicador real de jamming o spoofing GPS (fuente GPSJam.org).
            </p>
            <button
              onClick={() => onCorrelate(`GPSJam ${selected.data.hex.slice(0, 8)}`, selected.data.lat, selected.data.lon, 300)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
            >
              <Radar className="w-3.5 h-3.5" />
              Correlacionar con Vuelos y Noticias
            </button>
          </>
        )}

        {/* NASA FIRMS FIRE HOTSPOT */}
        {selected.kind === 'fire' && (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-orange-200">Foco Térmico Satelital</h3>
                <div className="font-mono text-[10px] text-slate-400">
                  {selected.data.satellite} · {selected.data.acqDate} {selected.data.acqTime}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-orange-500/20 border border-orange-400/45 font-mono text-[10px] text-orange-200 font-bold">
                Conf. {selected.data.confidence}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-center">
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">POTENCIA (FRP)</div>
                <div className="text-sm font-bold text-rose-300">{selected.data.frpMw} MW</div>
              </div>
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-[9px] text-slate-400">BRILLO TÉRMICO</div>
                <div className="text-sm font-bold text-amber-300">{selected.data.brightnessK} K</div>
              </div>
            </div>
            <div className="font-mono text-[10px] text-slate-400 bg-slate-900/75 p-2 rounded-lg border border-slate-800">
              Coord: {selected.data.lat.toFixed(4)}°, {selected.data.lon.toFixed(4)}° · Detección:{' '}
              {selected.data.dayNight === 'N' ? 'Nocturna' : 'Diurna'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onCorrelate('Foco NASA FIRMS', selected.data.lat, selected.data.lon, 150)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
              >
                <Radar className="w-3.5 h-3.5" />
                Correlacionar
              </button>
              <button
                onClick={() => onFlyTo(selected.data.lat, selected.data.lon, 65_000)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Acercar 3D
              </button>
            </div>
          </>
        )}

        {/* KIWISDR PUBLIC RADIO RECEIVER */}
        {selected.kind === 'sdr' && (
          <>
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-teal-200 truncate">{selected.data.name}</h3>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/45 font-mono text-[10px] text-emerald-200 shrink-0">
                  {selected.data.users}/{selected.data.maxUsers} libres
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">{selected.data.location}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1 text-[11px]">
              <div className="text-slate-300">
                <span className="text-slate-400">Bandas: </span>
                <span className="font-mono text-teal-300">{selected.data.bands}</span>
              </div>
              <div className="text-slate-300 truncate">
                <span className="text-slate-400">Antena: </span>
                {selected.data.antenna}
              </div>
              {selected.data.snr && (
                <div className="text-slate-400 font-mono text-[10px]">Relación señal/ruido (SNR): {selected.data.snr} dB</div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={selected.data.url}
                target="_blank"
                rel="noreferrer"
                className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-teal-500/25 hover:bg-teal-500/35 border border-teal-400/50 text-teal-100 font-bold"
              >
                <Radio className="w-3.5 h-3.5" />
                Abrir Sintonizador SDR en Vivo
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                onClick={() => onFlyTo(selected.data.lat, selected.data.lon, 120_000)}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Enfocar Antena 3D
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
