export type ShaderMode = 'standard' | 'nvg' | 'flir' | 'crt';
export type BaseMapMode = 'satellite' | 'dark' | 'topo';

export type LayerKey =
  | 'shodan'
  | 'subdomains'
  | 'cameras'
  | 'threats'
  | 'outages'
  | 'cables'
  | 'landingPoints'
  | 'satellites'
  | 'launches'
  | 'spaceWeather'
  | 'flights'
  | 'flightTrails'
  | 'military'
  | 'ships'
  | 'earthquakes'
  | 'eonet'
  | 'gdelt'
  | 'weatherRadar'
  | 'dayNight'
  | 'buildings3d'
  | 'geofences'
  | 'customNotes'
  | 'torNodes'
  | 'gpsJam'
  | 'firmsFires'
  | 'kiwiSdr';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface RdapInfo {
  name: string | null;
  cidr: string | null;
  handle: string | null;
}

export interface DnsSecurityInfo {
  mx: string[];
  ns: string[];
  spf: boolean;
  dmarc: boolean;
}

export interface HttpHeadersInfo {
  server: string | null;
  hsts: boolean;
  csp: boolean;
  xfo: boolean;
  xcto: boolean;
  status: number | null;
}

export interface DetectedService {
  port: number;
  protocol: string;
  name: string;
  product?: string;
  version?: string;
}

export interface AssetSnapshot {
  scanned_at: string;
  open_ports: number[];
  cves: string[];
  risk_level: RiskLevel;
}

export interface AssetDiff {
  addedPorts: number[];
  removedPorts: number[];
  addedCves: string[];
  removedCves: string[];
  comparedTo: string;
}

export interface CveDetail {
  id: string;
  cvss: number | null;
  severity: string;
  summary: string;
  published: string | null;
  source: string;
}

export interface ReputationInfo {
  listed: boolean;
  sources: string[];
  kevCves: string[];
  isTorExit?: boolean;
}

export interface MonitoredAsset {
  id: string;
  label: string;
  target: string;
  ip_address: string;
  asset_type: 'vps' | 'home' | 'office' | 'cloud' | 'dns' | 'custom';
  lat: number;
  lon: number;
  city: string;
  country_code: string;
  country?: string;
  org: string;
  asn: string | null;
  open_ports: number[];
  cves: string[];
  cpes: string[];
  tags: string[];
  hostnames: string[];
  ssl_expires_at: string | null;
  ssl_issuer: string | null;
  risk_level: RiskLevel;
  indexed_by_shodan?: boolean;
  last_scanned_at: string;
  is_public?: boolean;
  rdap?: RdapInfo | null;
  dns_security?: DnsSecurityInfo | null;
  http_headers?: HttpHeadersInfo | null;
  services?: DetectedService[];
  os_guess?: string | null;
  source_tag?: 'shodan' | 'nmap-xml' | 'lan-local';
  history?: AssetSnapshot[];
  last_diff?: AssetDiff | null;
  reputation?: ReputationInfo | null;
}

export interface SubdomainNode {
  id: string;
  subdomain: string;
  rootDomain: string;
  ip: string;
  lat: number;
  lon: number;
  city: string;
  country_code: string;
  org: string;
  rootLat: number;
  rootLon: number;
}

export interface CameraFeed {
  id: string;
  name: string;
  city: string;
  country: string;
  category: 'public' | 'traffic' | 'space' | 'nature' | 'own_cctv';
  stream_type: 'youtube' | 'webrtc' | 'hls' | 'mp4' | 'mjpeg' | 'snapshot' | 'iframe';
  stream_url: string;
  poster_url?: string;
  source_network?: string;
  lat: number;
  lon: number;
  altitude_m: number;
  heading_deg: number;
  fov_deg: number;
  range_m: number;
  is_public: boolean;
  ai_enabled?: boolean;
  description?: string;
}

export interface CyberEvent {
  id: string;
  source_ip: string;
  source_lat: number;
  source_lon: number;
  source_country: string;
  source_city?: string;
  target_lat: number;
  target_lon: number;
  event_type: 'ssh_bruteforce' | 'port_scan' | 'http_exploit' | 'botnet_c2' | 'bgp_anomaly';
  severity: RiskLevel;
  dest_port: number;
  protocol: string;
  payload_summary: string;
  created_at: string;
  live_feed?: boolean;
}

export interface InternetOutage {
  id: string;
  entityName: string;
  entityType: string;
  countryCode: string;
  level: 'critical' | 'warning';
  datasource: string;
  lat: number;
  lon: number;
  time: number;
  summary: string;
}

export interface GdeltNewsEvent {
  id: string;
  title: string;
  locationName: string;
  lat: number;
  lon: number;
  url: string;
  domain: string;
  count: number;
  category: string;
}

export interface ShipVessel {
  mmsi: string;
  name: string;
  shipType: string;
  lat: number;
  lon: number;
  speedKt: number;
  heading: number;
  destination?: string;
  source: string;
}

export interface SubmarineCable {
  id: string;
  name: string;
  color: string;
  lines: Array<Array<[number, number]>>;
}

export interface SatelliteOrbitPoint {
  lat: number;
  lon: number;
  altKm: number;
}

export interface SatelliteEntity {
  id: string;
  name: string;
  noradId: string;
  line1: string;
  line2: string;
  lat: number;
  lon: number;
  altKm: number;
  velocityKmS: number;
  featured: boolean;
  orbitPath?: SatelliteOrbitPoint[];
}

export interface FlightAircraft {
  hex: string;
  callsign: string;
  lat: number;
  lon: number;
  alt_ft: number;
  speed_kt: number;
  heading: number;
  aircraft_type: string;
  registration: string;
  source: string;
  isMilitary?: boolean;
  squawk?: string;
}

export interface EarthquakeEvent {
  id: string;
  place: string;
  magnitude: number;
  depthKm: number;
  lat: number;
  lon: number;
  time: number;
  url: string;
}

export interface CisaKevItem {
  cveID: string;
  vendorProject: string;
  product: string;
  vulnerabilityName: string;
  dateAdded: string;
  shortDescription: string;
  knownRansomware: string;
}

export interface LandingPointEntity {
  id: string;
  name: string;
  kind: 'landing' | 'ixp';
  country: string;
  lat: number;
  lon: number;
  detail: string;
}

export interface RocketLaunchEntity {
  id: string;
  name: string;
  provider: string;
  padName: string;
  locationName: string;
  net: string;
  statusEs: string;
  missionSummary: string;
  lat: number;
  lon: number;
  url?: string;
}

export interface SpaceWeatherData {
  kpIndex: number;
  stormLevelEs: string;
  gpsRiskEs: string;
  auroraLatDeg: number;
  updatedAt: string;
  alerts: Array<{ id: string; time: string; messageEs: string }>;
}

export interface RadioStation {
  id: string;
  name: string;
  country: string;
  language: string;
  tags: string;
  streamUrl: string;
  favicon?: string;
}

export interface PlaceSearchResult {
  name: string;
  city?: string;
  country?: string;
  region?: string;
  lat: number;
  lon: number;
  type: string;
}

export interface CustomNoteMarker {
  id: string;
  title: string;
  note: string;
  lat: number;
  lon: number;
  createdAt: string;
}

export interface WeatherStation {
  id: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  tempC: number;
  feelsLikeC: number;
  humidity: number;
  cloudCover: number;
  precipitationMm: number;
  windKmh: number;
  windGustKmh?: number | null;
  windDir: string;
  pressureHpa: number;
  weatherCode: number;
  conditionEs: string;
  emoji: string;
  updatedAt: string;
  aqi?: number | null;
  pm25?: number | null;
  uvIndex?: number | null;
  uvLabelEs?: string | null;
  aqiLabelEs?: string | null;
  timezone?: string | null;
  utcOffsetSeconds?: number | null;
  sunrise?: string | null;
  sunset?: string | null;
  marine?: MarineConditions | null;
  hourlyForecast?: HourlyForecastPoint[];
  dailyForecast?: DailyForecastPoint[];
  rainAlertEs?: string | null;
}

export interface HourlyForecastPoint {
  hour: string;
  tempC: number;
  rainProb: number;
  emoji: string;
}

export interface DailyForecastPoint {
  date: string;
  dayLabelEs: string;
  weatherCode: number;
  conditionEs: string;
  emoji: string;
  tempMinC: number;
  tempMaxC: number;
  rainProbMax: number;
  precipitationMm: number;
  windMaxKmh: number;
  uvMax: number | null;
  sunrise: string | null;
  sunset: string | null;
}

export interface FavoriteCity {
  id: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
}

export interface DolarQuote {
  casa: string;
  nombre: string;
  compra: number;
  venta: number;
  updatedAt: string;
}

export interface CryptoQuote {
  id: string;
  symbol: string;
  name: string;
  usd: number;
  change24h: number;
}

export interface MarketSnapshot {
  dollars: DolarQuote[];
  cryptos: CryptoQuote[];
  updatedAt: string;
}

export interface MyLocationInfo {
  city: string;
  country: string;
  lat: number;
  lon: number;
  ip: string | null;
}

export interface MarineConditions {
  waveHeightM: number | null;
  wavePeriodS: number | null;
  waveDir: string | null;
  seaTempC: number | null;
}

export interface FirmsHotspot {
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
}

export interface KiwiSdrStation {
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
}

export interface PhishingCheckResult {
  input: string;
  domain: string;
  ip: string | null;
  verdict: 'safe' | 'suspicious' | 'malicious';
  verdictEs: string;
  sources: string[];
  matchedUrl?: string | null;
  isTorExit?: boolean;
  checkedAt: string;
}

export interface ServiceStatusItem {
  id: string;
  name: string;
  indicator: 'none' | 'minor' | 'major' | 'critical' | 'unknown';
  statusEs: string;
  descriptionEs: string;
  url: string;
  updatedAt: string;
}

export interface TorNodeEntity {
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

export interface GpsJamZone {
  hex: string;
  lat: number;
  lon: number;
  boundary: Array<[number, number]>;
  goodAircraft: number;
  badAircraft: number;
  ratio: number;
  level: 'medium' | 'high';
  date: string;
}

export interface IssPassPrediction {
  startTime: string;
  peakTime: string;
  endTime: string;
  durationMin: number;
  maxElevationDeg: number;
  directionEs: string;
  visibilityEs: string;
}

export interface NaturalEvent {
  id: string;
  title: string;
  category: string;
  lat: number;
  lon: number;
  date: string;
  link?: string;
}

export interface GeofenceZone {
  id: string;
  name: string;
  lat: number;
  lon: number;
  radiusKm: number;
  createdAt: string;
}

export interface RulerPoint {
  lat: number;
  lon: number;
}

export interface SocAlert {
  id: string;
  severity: RiskLevel;
  category:
    | 'cyber-news'
    | 'cisa-kev'
    | 'cable-seismic'
    | 'earthquake'
    | 'ssl'
    | 'asset-diff'
    | 'outage'
    | 'geofence'
    | 'threat'
    | 'military'
    | 'eonet'
    | 'space-weather'
    | 'service-outage';
  title: string;
  detail: string;
  lat?: number;
  lon?: number;
  url?: string;
  timestamp: string;
}

export interface IntegrationSettings {
  telegramBotToken: string;
  telegramChatId: string;
  telegramAutoAlerts: boolean;
  windyApiKey: string;
  cesiumIonToken: string;
  soundEnabled: boolean;
  autoScanFlights: boolean;
  autoMonitorAssets: boolean;
}

export type TrackTarget =
  | { kind: 'satellite'; id: string; label: string }
  | { kind: 'flight'; id: string; label: string; isMilitary?: boolean };

export type SelectedEntity =
  | { kind: 'asset'; data: MonitoredAsset }
  | { kind: 'subdomain'; data: SubdomainNode }
  | { kind: 'camera'; data: CameraFeed }
  | { kind: 'threat'; data: CyberEvent }
  | { kind: 'outage'; data: InternetOutage }
  | { kind: 'gdelt'; data: GdeltNewsEvent }
  | { kind: 'ship'; data: ShipVessel }
  | { kind: 'satellite'; data: SatelliteEntity }
  | { kind: 'flight'; data: FlightAircraft }
  | { kind: 'earthquake'; data: EarthquakeEvent }
  | { kind: 'eonet'; data: NaturalEvent }
  | { kind: 'weather'; data: WeatherStation }
  | { kind: 'landing'; data: LandingPointEntity }
  | { kind: 'launch'; data: RocketLaunchEntity }
  | { kind: 'note'; data: CustomNoteMarker }
  | { kind: 'tor'; data: TorNodeEntity }
  | { kind: 'gpsjam'; data: GpsJamZone }
  | { kind: 'fire'; data: FirmsHotspot }
  | { kind: 'sdr'; data: KiwiSdrStation }
  | { kind: 'cable'; data: SubmarineCable };

export interface CorrelationMatch {
  entityKind: 'asset' | 'camera' | 'earthquake' | 'eonet' | 'flight' | 'threat' | 'ship' | 'outage' | 'gdelt';
  id: string;
  name: string;
  distanceKm: number;
  lat: number;
  lon: number;
  detail: string;
}

export interface CorrelationContext {
  originName: string;
  lat: number;
  lon: number;
  radiusKm: number;
  matches: CorrelationMatch[];
  source: 'postgis' | 'local-haversine';
}

export interface FlyToTarget {
  lat: number;
  lon: number;
  height: number;
  pitchDeg?: number;
  headingDeg?: number;
  nonce: number;
}

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseName: string;
  releaseNotes: string;
  releaseUrl: string;
  installerUrl: string | null;
  installerName: string | null;
  portableUrl: string | null;
  portableName: string | null;
  publishedAt: string | null;
  checkedAt: string;
}
