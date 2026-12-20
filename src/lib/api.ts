import { getEdgeFunctionsBaseUrl, isSupabaseConfigured } from './supabase';
import type {
  AppUpdateInfo,
  CameraFeed,
  CisaKevItem,
  CveDetail,
  CyberEvent,
  EarthquakeEvent,
  FirmsHotspot,
  FlightAircraft,
  GdeltNewsEvent,
  GpsJamZone,
  InternetOutage,
  KiwiSdrStation,
  LandingPointEntity,
  MarineConditions,
  MarketSnapshot,
  MonitoredAsset,
  MyLocationInfo,
  NaturalEvent,
  PhishingCheckResult,
  PlaceSearchResult,
  RadioStation,
  RocketLaunchEntity,
  ServiceStatusItem,
  ShipVessel,
  SpaceWeatherData,
  SubdomainNode,
  SubmarineCable,
  TorNodeEntity,
  WeatherStation,
} from '../types/geoeye';

const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

function buildEndpoint(localPath: string, edgeFunction: string, query = ''): { url: string; headers: HeadersInit } {
  const qs = query ? `?${query}` : '';
  // En desarrollo local (`vite dev`) usamos el proxy local /api para respuesta instantánea;
  // en producción estática (Cloudflare Pages / Vercel) usamos Supabase Edge Functions si están configuradas.
  if (import.meta.env.PROD && isSupabaseConfigured) {
    const base = getEdgeFunctionsBaseUrl();
    if (base) {
      return {
        url: `${base}/${edgeFunction}${qs}`,
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      };
    }
  }
  return { url: `${localPath}${qs}`, headers: {} };
}

export async function auditShodanTarget(
  target: string,
  label?: string,
  assetType: MonitoredAsset['asset_type'] = 'vps',
): Promise<MonitoredAsset> {
  const { url, headers } = buildEndpoint(
    '/api/shodan-audit',
    'shodan-audit',
    `target=${encodeURIComponent(target.trim())}`,
  );
  const res = await fetch(url, { headers });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Error auditando ${target}`);
  }
  return {
    id: `asset-${data.ip_address}-${Date.now()}`,
    label: label?.trim() || `${data.target} (${data.org || data.ip_address})`,
    target: data.target,
    ip_address: data.ip_address,
    asset_type: assetType,
    lat: data.lat,
    lon: data.lon,
    city: data.city,
    country_code: data.country_code,
    country: data.country,
    org: data.org,
    asn: data.asn,
    open_ports: data.open_ports ?? [],
    cves: data.cves ?? [],
    cpes: data.cpes ?? [],
    tags: data.tags ?? [],
    hostnames: data.hostnames ?? [],
    ssl_expires_at: data.ssl_expires_at ?? null,
    ssl_issuer: data.ssl_issuer ?? null,
    risk_level: data.risk_level ?? 'low',
    indexed_by_shodan: data.indexed_by_shodan,
    last_scanned_at: data.last_scanned_at ?? new Date().toISOString(),
    rdap: data.rdap ?? null,
    dns_security: data.dns_security ?? null,
    http_headers: data.http_headers ?? null,
    reputation: data.reputation ?? null,
    source_tag: data.source_tag ?? 'shodan',
  };
}

export async function fetchCveDetail(cveId: string): Promise<CveDetail> {
  const res = await fetch(`/api/cve-info?id=${encodeURIComponent(cveId)}`);
  if (!res.ok) {
    return {
      id: cveId,
      cvss: null,
      severity: 'UNKNOWN',
      summary: 'No se pudo obtener detalle de NVD/CIRCL.',
      published: null,
      source: 'error',
    };
  }
  return (await res.json()) as CveDetail;
}

function translateUsgsPlace(place: string): string {
  return place
    .replace(/\bkm ([NSEW]{1,3}) of\b/g, 'km al $1 de')
    .replace(/\bof\b/g, 'de')
    .replace(/\bSouth of\b/gi, 'Al sur de')
    .replace(/\bNorth of\b/gi, 'Al norte de')
    .replace(/\bEast of\b/gi, 'Al este de')
    .replace(/\bWest of\b/gi, 'Al oeste de')
    .replace(/\bOffshore\b/gi, 'Frente a la costa de')
    .replace(/\bregion\b/gi, 'región')
    .replace(/\bIslands?\b/gi, 'Islas')
    .replace(/\bCoast\b/gi, 'Costa');
}

function translateEonetCategory(cat: string): string {
  const map: Record<string, string> = {
    Wildfires: 'Incendios forestales',
    'Severe Storms': 'Tormentas severas',
    Volcanoes: 'Volcanes',
    'Sea and Lake Ice': 'Hielo marino / Icebergs',
    Floods: 'Inundaciones',
    Earthquakes: 'Sismos',
    Drought: 'Sequía',
    'Dust and Haze': 'Tormenta de polvo',
    Landslides: 'Deslizamientos',
    'Temperature Extremes': 'Temperaturas extremas',
    Snow: 'Nevadas intensas',
  };
  return map[cat] || cat;
}

function translateEonetTitle(title: string): string {
  return title
    .replace(/\bTropical Cyclone\b/gi, 'Ciclón Tropical')
    .replace(/\bTropical Storm\b/gi, 'Tormenta Tropical')
    .replace(/\bHurricane\b/gi, 'Huracán')
    .replace(/\bTyphoon\b/gi, 'Tifón')
    .replace(/\bWildfire\b/gi, 'Incendio forestal')
    .replace(/\bPrescribed Fire\b/gi, 'Quema controlada')
    .replace(/\bVolcano\b/gi, 'Volcán')
    .replace(/\bIceberg\b/gi, 'Iceberg')
    .replace(/\bFire\b/gi, 'Incendio');
}

export async function fetchEarthquakes(): Promise<EarthquakeEvent[]> {
  const { url, headers } = buildEndpoint('/api/feeds/earthquakes', 'live-feeds', 'feed=earthquakes');
  const res = await fetch(url, { headers });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.features ?? [])
    .filter((f: { geometry?: { coordinates?: number[] } }) => Array.isArray(f.geometry?.coordinates))
    .slice(0, 80)
    .map(
      (f: {
        id: string;
        properties: { place?: string; mag?: number; time?: number; url?: string };
        geometry: { coordinates: [number, number, number] };
      }) => ({
        id: f.id,
        place: translateUsgsPlace(f.properties.place || 'Zona sísmica'),
        magnitude: Number(f.properties.mag ?? 0),
        lon: f.geometry.coordinates[0],
        lat: f.geometry.coordinates[1],
        depthKm: Number(f.geometry.coordinates[2] ?? 10),
        time: Number(f.properties.time ?? Date.now()),
        url: f.properties.url || 'https://earthquake.usgs.gov/',
      }),
    );
}

export async function fetchEonetEvents(): Promise<NaturalEvent[]> {
  const { url, headers } = buildEndpoint('/api/feeds/eonet', 'live-feeds', 'feed=eonet');
  const res = await fetch(url, { headers });
  if (!res.ok) return [];
  const data = await res.json();
  const events: NaturalEvent[] = [];
  for (const ev of data.events ?? []) {
    const geom = Array.isArray(ev.geometry) ? ev.geometry[ev.geometry.length - 1] : null;
    if (!geom || geom.type !== 'Point' || !Array.isArray(geom.coordinates)) continue;
    events.push({
      id: ev.id,
      title: translateEonetTitle(String(ev.title ?? 'Evento Natural')),
      category: translateEonetCategory(ev.categories?.[0]?.title ?? 'Evento Natural'),
      lon: Number(geom.coordinates[0]),
      lat: Number(geom.coordinates[1]),
      date: geom.date ?? '',
      link: ev.sources?.[0]?.url,
    });
  }
  return events;
}

export async function fetchSatelliteTles(): Promise<{ tle: string; source: string }> {
  const { url, headers } = buildEndpoint('/api/feeds/satellites', 'live-feeds', 'feed=satellites');
  const res = await fetch(url, { headers });
  if (!res.ok) return { tle: '', source: 'error' };
  const data = await res.json();
  return { tle: data.tle ?? '', source: data.source ?? 'celestrak' };
}

export async function fetchFlights(
  lat: number,
  lon: number,
  dist = 220,
): Promise<{ flights: FlightAircraft[]; source: string }> {
  const { url, headers } = buildEndpoint(
    '/api/feeds/flights',
    'live-feeds',
    `feed=flights&lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}&dist=${dist}`,
  );
  const res = await fetch(url, { headers });
  if (!res.ok) return { flights: [], source: 'error' };
  const data = await res.json();
  return { flights: data.flights ?? [], source: data.source ?? 'adsb.lol' };
}

export async function fetchSubmarineCables(): Promise<{ cables: SubmarineCable[]; source: string }> {
  const { url, headers } = buildEndpoint('/api/feeds/cables', 'live-feeds', 'feed=cables');
  const res = await fetch(url, { headers });
  if (!res.ok) return { cables: [], source: 'error' };
  const data = await res.json();
  const cables: SubmarineCable[] = [];
  for (const f of data.features ?? []) {
    const id = String(f.properties?.id ?? `cable-${cables.length}`);
    const name = String(f.properties?.name ?? id);
    const color = String(f.properties?.color ?? '#22d3ee');
    if (f.geometry?.type === 'LineString' && Array.isArray(f.geometry.coordinates)) {
      cables.push({ id, name, color, lines: [f.geometry.coordinates] });
    } else if (f.geometry?.type === 'MultiLineString' && Array.isArray(f.geometry.coordinates)) {
      cables.push({ id, name, color, lines: f.geometry.coordinates });
    }
  }
  return { cables, source: data.source ?? 'telegeography' };
}

export async function fetchCyberThreats(): Promise<{ events: CyberEvent[]; source: string }> {
  const { url, headers } = buildEndpoint('/api/feeds/threats', 'live-feeds', 'feed=threats');
  const res = await fetch(url, { headers });
  if (!res.ok) return { events: [], source: 'error' };
  const data = await res.json();
  return { events: data.events ?? [], source: data.source ?? 'abuse.ch' };
}

export async function fetchDotCameras(): Promise<{ cameras: CameraFeed[]; source: string }> {
  const { url, headers } = buildEndpoint('/api/feeds/cameras', 'live-feeds', 'feed=cameras');
  const res = await fetch(url, { headers });
  if (!res.ok) return { cameras: [], source: 'error' };
  const data = await res.json();
  return { cameras: data.cameras ?? [], source: data.source ?? 'gov-dot' };
}

export async function fetchTrackedFlightByHex(
  hex: string,
): Promise<{ flight: FlightAircraft | null; seenSec?: number; updatedAt?: string }> {
  try {
    const res = await fetch(`/api/feeds/flight-track?hex=${encodeURIComponent(hex.trim())}&_t=${Date.now()}`);
    if (!res.ok) return { flight: null };
    return (await res.json()) as { flight: FlightAircraft | null; seenSec?: number; updatedAt?: string };
  } catch {
    return { flight: null };
  }
}

export async function fetchMilitaryFlights(): Promise<{ flights: FlightAircraft[]; source: string }> {
  const res = await fetch('/api/feeds/military');
  if (!res.ok) return { flights: [], source: 'error' };
  const data = await res.json();
  return { flights: data.flights ?? [], source: data.source ?? 'adsb.lol-mil' };
}

export async function fetchWeatherRadarMeta(): Promise<{
  tileUrl: string | null;
  globalPrecipUrl: string | null;
  time?: number;
}> {
  const res = await fetch('/api/feeds/radar');
  if (!res.ok) return { tileUrl: null, globalPrecipUrl: null };
  return (await res.json()) as { tileUrl: string | null; globalPrecipUrl: string | null; time?: number };
}

export async function fetchWorldWeather(): Promise<WeatherStation[]> {
  const res = await fetch('/api/feeds/weather');
  if (!res.ok) return [];
  const data = (await res.json()) as { stations?: WeatherStation[] };
  return data.stations ?? [];
}

export async function fetchPointWeather(lat: number, lon: number): Promise<WeatherStation | null> {
  const res = await fetch(`/api/feeds/weather?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { station?: WeatherStation | null };
  return data.station ?? null;
}

export async function fetchCisaKev(): Promise<{ items: CisaKevItem[]; totalCatalog: number }> {
  const res = await fetch('/api/feeds/cisa-kev');
  if (!res.ok) return { items: [], totalCatalog: 0 };
  const d = (await res.json()) as { items?: CisaKevItem[]; totalCatalog?: number };
  return { items: d.items ?? [], totalCatalog: d.totalCatalog ?? 0 };
}

export async function fetchLandingPoints(): Promise<LandingPointEntity[]> {
  const res = await fetch('/api/feeds/landing-points');
  if (!res.ok) return [];
  const d = (await res.json()) as { points?: LandingPointEntity[] };
  return d.points ?? [];
}

export async function fetchSpaceWeather(): Promise<SpaceWeatherData | null> {
  const res = await fetch('/api/feeds/space-weather');
  if (!res.ok) return null;
  return (await res.json()) as SpaceWeatherData;
}

export async function fetchRocketLaunches(): Promise<RocketLaunchEntity[]> {
  const res = await fetch('/api/feeds/launches');
  if (!res.ok) return [];
  const d = (await res.json()) as { launches?: RocketLaunchEntity[] };
  return d.launches ?? [];
}

export async function fetchWorldRadios(countryCode = 'AR'): Promise<RadioStation[]> {
  const res = await fetch(`/api/feeds/radios?country=${encodeURIComponent(countryCode)}`);
  if (!res.ok) return [];
  const d = (await res.json()) as { stations?: RadioStation[] };
  return d.stations ?? [];
}

export async function searchWorldPlaces(query: string): Promise<PlaceSearchResult[]> {
  const res = await fetch(`/api/feeds/place-search?q=${encodeURIComponent(query)}`);
  if (!res.ok) return [];
  const d = (await res.json()) as { results?: PlaceSearchResult[] };
  return d.results ?? [];
}

export async function fetchInternetOutages(): Promise<{ outages: InternetOutage[]; source: string }> {
  const res = await fetch('/api/feeds/outages');
  if (!res.ok) return { outages: [], source: 'error' };
  const data = await res.json();
  return { outages: data.outages ?? [], source: data.source ?? 'ioda' };
}

export async function fetchGdeltEvents(): Promise<{ events: GdeltNewsEvent[]; source: string }> {
  const res = await fetch('/api/feeds/gdelt');
  if (!res.ok) return { events: [], source: 'error' };
  const data = await res.json();
  return { events: data.events ?? [], source: data.source ?? 'gdelt' };
}

export async function fetchShipsAis(): Promise<{ ships: ShipVessel[]; source: string }> {
  const res = await fetch('/api/feeds/ships');
  if (!res.ok) return { ships: [], source: 'error' };
  const data = await res.json();
  return { ships: data.ships ?? [], source: data.source ?? 'ais' };
}

export async function fetchSubdomainMap(domain: string): Promise<{
  rootDomain: string;
  rootLat: number;
  rootLon: number;
  nodes: SubdomainNode[];
}> {
  const res = await fetch(`/api/subdomains?domain=${encodeURIComponent(domain.trim())}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Error mapeando subdominios de ${domain}`);
  return data;
}

export async function fetchWindyCameras(
  lat: number,
  lon: number,
  windyApiKey = '',
  radius = 250,
): Promise<CameraFeed[]> {
  const headers: HeadersInit = {};
  if (windyApiKey.trim()) {
    headers['x-windy-key'] = windyApiKey.trim();
  }
  const res = await fetch(
    `/api/feeds/windy-cameras?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}&radius=${radius}`,
    { headers },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Error consultando Windy Webcams API');
  return data.cameras ?? [];
}

export async function sendTelegramAlert(botToken: string, chatId: string, text: string): Promise<void> {
  const res = await fetch('/api/telegram-notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ botToken, chatId, text }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Error enviando alerta a Telegram');
}

export async function checkAppUpdate(force = false): Promise<AppUpdateInfo | null> {
  try {
    const res = await fetch(`/api/app/update-check${force ? '?force=1' : ''}`);
    if (!res.ok) return null;
    return (await res.json()) as AppUpdateInfo;
  } catch {
    return null;
  }
}

export async function checkPhishingUrl(query: string): Promise<PhishingCheckResult> {
  const res = await fetch(`/api/phishing-check?q=${encodeURIComponent(query.trim())}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Error verificando enlace/dominio.');
  return data as PhishingCheckResult;
}

export async function fetchServiceStatus(): Promise<ServiceStatusItem[]> {
  try {
    const res = await fetch('/api/feeds/service-status');
    if (!res.ok) return [];
    const d = (await res.json()) as { services?: ServiceStatusItem[] };
    return d.services ?? [];
  } catch {
    return [];
  }
}

export async function fetchTorNodes(): Promise<TorNodeEntity[]> {
  try {
    const res = await fetch('/api/feeds/tor-nodes');
    if (!res.ok) return [];
    const d = (await res.json()) as { nodes?: TorNodeEntity[] };
    return d.nodes ?? [];
  } catch {
    return [];
  }
}

export async function fetchGpsJamZones(): Promise<{ zones: GpsJamZone[]; date: string }> {
  try {
    const res = await fetch('/api/feeds/gpsjam');
    if (!res.ok) return { zones: [], date: '' };
    const d = (await res.json()) as { zones?: GpsJamZone[]; date?: string };
    return { zones: d.zones ?? [], date: d.date ?? '' };
  } catch {
    return { zones: [], date: '' };
  }
}

export async function fetchFirmsFires(): Promise<{ fires: FirmsHotspot[]; totalRaw: number }> {
  try {
    const res = await fetch('/api/feeds/firms-fires');
    if (!res.ok) return { fires: [], totalRaw: 0 };
    const d = (await res.json()) as { fires?: FirmsHotspot[]; totalRaw?: number };
    return { fires: d.fires ?? [], totalRaw: d.totalRaw ?? 0 };
  } catch {
    return { fires: [], totalRaw: 0 };
  }
}

export async function fetchKiwiSdr(): Promise<{ stations: KiwiSdrStation[]; totalActive: number }> {
  try {
    const res = await fetch('/api/feeds/kiwi-sdr');
    if (!res.ok) return { stations: [], totalActive: 0 };
    const d = (await res.json()) as { stations?: KiwiSdrStation[]; totalActive?: number };
    return { stations: d.stations ?? [], totalActive: d.totalActive ?? 0 };
  } catch {
    return { stations: [], totalActive: 0 };
  }
}

export async function fetchMarinePoint(lat: number, lon: number): Promise<MarineConditions | null> {
  try {
    const res = await fetch(`/api/feeds/marine?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`);
    if (!res.ok) return null;
    const d = (await res.json()) as { marine?: MarineConditions | null };
    return d.marine ?? null;
  } catch {
    return null;
  }
}

export async function fetchMarketsSnapshot(): Promise<MarketSnapshot | null> {
  try {
    const res = await fetch('/api/feeds/markets');
    if (!res.ok) return null;
    return (await res.json()) as MarketSnapshot;
  } catch {
    return null;
  }
}

export async function fetchMyLocation(): Promise<MyLocationInfo | null> {
  try {
    const res = await fetch('/api/feeds/my-location');
    if (!res.ok) return null;
    return (await res.json()) as MyLocationInfo;
  } catch {
    return null;
  }
}

/**
 * Verificación 100% privada (k-Anonymity HaveIBeenPwned):
 * Calcula SHA-1 localmente en tu navegador, envía SOLO los primeros 5 caracteres
 * y compara el resto del hash en tu PC. Tu contraseña jamás sale de tu dispositivo.
 */
export async function checkPasswordPwnedLocal(password: string): Promise<{ pwned: boolean; count: number }> {
  const bytes = new TextEncoder().encode(password);
  const hashBuf = await crypto.subtle.digest('SHA-1', bytes);
  const hex = Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  const prefix = hex.slice(0, 5);
  const suffix = hex.slice(5);

  const res = await fetch(`/api/pwned-range?prefix=${prefix}`);
  if (!res.ok) throw new Error('No se pudo consultar HaveIBeenPwned en este momento.');
  const body = await res.text();
  for (const line of body.split(/\r?\n/)) {
    const [lineSuffix, countStr] = line.trim().split(':');
    if (lineSuffix?.toUpperCase() === suffix) {
      const count = parseInt(countStr || '0', 10) || 0;
      return { pwned: count > 0, count };
    }
  }
  return { pwned: false, count: 0 };
}
