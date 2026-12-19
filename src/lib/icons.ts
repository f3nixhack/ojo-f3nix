import type { RiskLevel } from '../types/geoeye';

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

export function getShodanIcon(risk: RiskLevel): string {
  const palette: Record<RiskLevel, { fill: string; ring: string }> = {
    low: { fill: '#10b981', ring: '#34d399' },
    medium: { fill: '#f59e0b', ring: '#fbbf24' },
    high: { fill: '#f97316', ring: '#fb923c' },
    critical: { fill: '#ef4444', ring: '#f87171' },
  };
  const { fill, ring } = palette[risk];
  return svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
      <circle cx="18" cy="18" r="15" fill="${fill}" fill-opacity="0.18" stroke="${ring}" stroke-width="1.8" stroke-dasharray="4 3"/>
      <polygon points="18,6 28,12 28,24 18,30 8,24 8,12" fill="#070d19" stroke="${fill}" stroke-width="2"/>
      <circle cx="18" cy="18" r="4" fill="${fill}"/>
    </svg>
  `);
}

export const SUBDOMAIN_ICON = svgToDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26">
    <circle cx="13" cy="13" r="10" fill="#6366f1" fill-opacity="0.22" stroke="#a5b4fc" stroke-width="1.6"/>
    <circle cx="13" cy="13" r="4" fill="#818cf8" stroke="#eef2ff" stroke-width="1.2"/>
  </svg>
`);

export function getCameraIcon(isOwn: boolean): string {
  const stroke = isOwn ? '#a855f7' : '#22d3ee';
  const fill = isOwn ? '#c084fc' : '#67e8f9';
  return svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 34 34">
      <circle cx="17" cy="17" r="14" fill="#070d19" fill-opacity="0.88" stroke="${stroke}" stroke-width="2"/>
      <rect x="9" y="12" width="11" height="10" rx="2" fill="none" stroke="${fill}" stroke-width="1.8"/>
      <polygon points="20,15 26,12 26,22 20,19" fill="${fill}"/>
      <circle cx="13" cy="15" r="1.4" fill="#ef4444"/>
    </svg>
  `);
}

export const AIRCRAFT_ICON = svgToDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <path d="M14 2 L16.2 10 L25 14 L25 16.5 L16 14.3 L15.6 21.5 L19 23.8 L19 25.5 L14 24.2 L9 25.5 L9 23.8 L12.4 21.5 L12 14.3 L3 16.5 L3 14 L11.8 10 Z"
      fill="#38bdf8" stroke="#082f49" stroke-width="1.1"/>
  </svg>
`);

export const MILITARY_AIRCRAFT_ICON = svgToDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30">
    <path d="M15 2 L18 11 L27 17 L27 19.5 L17.5 16.8 L17 23 L21 25.5 L21 27.5 L15 25.8 L9 27.5 L9 25.5 L13 23 L12.5 16.8 L3 19.5 L3 17 L12 11 Z"
      fill="#f59e0b" stroke="#7c2d12" stroke-width="1.3"/>
    <circle cx="15" cy="14" r="2" fill="#ef4444"/>
  </svg>
`);

export const SHIP_ICON = svgToDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
    <polygon points="12,2 18,12 16,21 8,21 6,12" fill="#2dd4bf" stroke="#042f2e" stroke-width="1.4"/>
    <circle cx="12" cy="13" r="2" fill="#042f2e"/>
  </svg>
`);

export function getSatelliteIcon(featured: boolean): string {
  const col = featured ? '#facc15' : '#cbd5e1';
  return svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30">
      <rect x="3" y="11" width="7" height="8" rx="1" fill="${col}" fill-opacity="0.85" stroke="#0f172a" stroke-width="1"/>
      <rect x="20" y="11" width="7" height="8" rx="1" fill="${col}" fill-opacity="0.85" stroke="#0f172a" stroke-width="1"/>
      <line x1="10" y1="15" x2="20" y2="15" stroke="${col}" stroke-width="2"/>
      <circle cx="15" cy="15" r="3.8" fill="#0f172a" stroke="${col}" stroke-width="2"/>
    </svg>
  `);
}

export const THREAT_ORIGIN_ICON = svgToDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <circle cx="14" cy="14" r="11" fill="#ef4444" fill-opacity="0.22" stroke="#f87171" stroke-width="1.8"/>
    <path d="M14 7 L20 19 L8 19 Z" fill="#ef4444" stroke="#fee2e2" stroke-width="1.2"/>
    <circle cx="14" cy="16" r="1.4" fill="#fff"/>
  </svg>
`);

export function getOutageIcon(level: 'critical' | 'warning'): string {
  const col = level === 'critical' ? '#ef4444' : '#f59e0b';
  return svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30">
      <circle cx="15" cy="15" r="12" fill="${col}" fill-opacity="0.22" stroke="${col}" stroke-width="2"/>
      <path d="M16.5 6 L10 16 H15 L13.5 24 L20 14 H15 Z" fill="${col}" stroke="#fff" stroke-width="0.7"/>
    </svg>
  `);
}

export const GDELT_NEWS_ICON = svgToDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <circle cx="14" cy="14" r="11" fill="#ec4899" fill-opacity="0.2" stroke="#f472b6" stroke-width="1.8"/>
    <rect x="8.5" y="9" width="11" height="10" rx="1.5" fill="#1e1b4b" stroke="#f9a8d4" stroke-width="1.4"/>
    <line x1="10.5" y1="12" x2="17.5" y2="12" stroke="#f9a8d4" stroke-width="1.3"/>
    <line x1="10.5" y1="15" x2="15.5" y2="15" stroke="#f9a8d4" stroke-width="1.3"/>
  </svg>
`);

export const CYBER_NEWS_ICON = svgToDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30">
    <circle cx="15" cy="15" r="12" fill="#06b6d4" fill-opacity="0.22" stroke="#22d3ee" stroke-width="1.8"/>
    <path d="M15 6 L22 9.5 V15.5 C22 19.8 18.8 22.8 15 24 C11.2 22.8 8 19.8 8 15.5 V9.5 Z" fill="#082f49" stroke="#38bdf8" stroke-width="1.6"/>
    <circle cx="15" cy="15" r="2.2" fill="#f43f5e"/>
  </svg>
`);

export function getEonetIcon(category: string): string {
  const lower = category.toLowerCase();
  const color = lower.includes('fire') || lower.includes('volcan') ? '#f97316' : '#38bdf8';
  return svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
      <circle cx="14" cy="14" r="11" fill="${color}" fill-opacity="0.2" stroke="${color}" stroke-width="1.8"/>
      <polygon points="14,5 21,14 14,23 7,14" fill="${color}"/>
    </svg>
  `);
}

export function getLandingPointIcon(kind: 'landing' | 'ixp'): string {
  const stroke = kind === 'ixp' ? '#c084fc' : '#2dd4bf';
  const fill = kind === 'ixp' ? '#a855f7' : '#14b8a6';
  return svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
      <circle cx="14" cy="14" r="11" fill="#070d19" fill-opacity="0.88" stroke="${stroke}" stroke-width="1.9"/>
      <rect x="9" y="9" width="10" height="10" rx="2" fill="${fill}" fill-opacity="0.3" stroke="${stroke}" stroke-width="1.5"/>
      <circle cx="14" cy="14" r="2.6" fill="${stroke}"/>
    </svg>
  `);
}

export const ROCKET_LAUNCH_ICON = svgToDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="13" fill="#0f172a" fill-opacity="0.88" stroke="#fb923c" stroke-width="1.8"/>
    <path d="M16 5 C19.5 9 20.5 14 20 19 L12 19 C11.5 14 12.5 9 16 5 Z" fill="#fed7aa" stroke="#f97316" stroke-width="1.2"/>
    <polygon points="12,16 8,21 12,20" fill="#f97316"/>
    <polygon points="20,16 24,21 20,20" fill="#f97316"/>
    <polygon points="14,20 18,20 16,27" fill="#ef4444"/>
    <circle cx="16" cy="13" r="1.8" fill="#0ea5e9"/>
  </svg>
`);

export const CUSTOM_NOTE_ICON = svgToDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30">
    <circle cx="15" cy="15" r="12" fill="#1e1b08" fill-opacity="0.9" stroke="#facc15" stroke-width="2"/>
    <path d="M10 9 H20 V19 L16 22 H10 Z" fill="#facc15" fill-opacity="0.25" stroke="#fde047" stroke-width="1.5"/>
    <line x1="12.5" y1="13" x2="17.5" y2="13" stroke="#fef08a" stroke-width="1.4"/>
    <line x1="12.5" y1="16" x2="16.5" y2="16" stroke="#fef08a" stroke-width="1.4"/>
  </svg>
`);

export const TOR_EXIT_ICON = svgToDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <circle cx="14" cy="14" r="11" fill="#2e1065" fill-opacity="0.9" stroke="#c084fc" stroke-width="1.8"/>
    <circle cx="14" cy="14" r="7" fill="none" stroke="#a855f7" stroke-width="1.5"/>
    <circle cx="14" cy="14" r="3.2" fill="#e9d5ff"/>
  </svg>
`);

export const KIWI_SDR_ICON = svgToDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <circle cx="14" cy="14" r="11" fill="#052e2b" fill-opacity="0.9" stroke="#2dd4bf" stroke-width="1.8"/>
    <path d="M9.5 11.5 A6 6 0 0 1 18.5 11.5" fill="none" stroke="#5eead4" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M11.5 14 A3.5 3.5 0 0 1 16.5 14" fill="none" stroke="#99f6e4" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="14" cy="15.5" r="2" fill="#34d399"/>
    <line x1="14" y1="17.5" x2="14" y2="21.5" stroke="#5eead4" stroke-width="1.7" stroke-linecap="round"/>
  </svg>
`);
