import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Activity,
  Anchor,
  ArrowUpCircle,
  Bell,
  Building2,
  Cable,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudRain,
  Cpu,
  Crosshair,
  DollarSign,
  Eye,
  Flame,
  GitBranch,
  Globe,
  HelpCircle,
  Layers,
  LocateFixed,
  Map,
  MapPin,
  Moon,
  Newspaper,
  Plane,
  Play,
  Radar,
  Radio,
  RefreshCw,
  Rocket,
  Route,
  Ruler,
  Satellite,
  Search,
  Server,
  Settings,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Square,
  StickyNote,
  Sun,
  Trash2,
  Tv,
  Upload,
  Video,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { Globe3D } from './components/Globe3D';
import { InspectorPanel } from './components/InspectorPanel';
import { OpsWallModal } from './components/OpsWallModal';
import { EdgeAiOverlay } from './components/EdgeAiOverlay';
import { SupabaseModal } from './components/SupabaseModal';
import { CorrelationCard } from './components/CorrelationCard';
import { AlertsModal } from './components/AlertsModal';
import { IntegrationsModal } from './components/IntegrationsModal';
import { RadioModal } from './components/RadioModal';
import { UpdateModal } from './components/UpdateModal';
import { WelcomeModal } from './components/WelcomeModal';
import { SecurityCheckModal } from './components/SecurityCheckModal';
import { MyCityModal } from './components/MyCityModal';
import {
  isAndroidApp,
  maybeShowAndroidInterstitial,
  notifyAndroidAppReady,
  preloadAndroidInterstitial,
  shareFromAndroidOrWeb,
} from './lib/androidBridge';
import {
  auditShodanTarget,
  checkAppUpdate,
  checkPhishingUrl,
  fetchCisaKev,
  fetchCyberThreats,
  fetchDotCameras,
  fetchEarthquakes,
  fetchEonetEvents,
  fetchFirmsFires,
  fetchFlights,
  fetchGdeltEvents,
  fetchGpsJamZones,
  fetchInternetOutages,
  fetchKiwiSdr,
  fetchLandingPoints,
  fetchMarketsSnapshot,
  fetchMilitaryFlights,
  fetchMyLocation,
  fetchPointWeather,
  fetchRocketLaunches,
  fetchSatelliteTles,
  fetchServiceStatus,
  fetchShipsAis,
  fetchSpaceWeather,
  fetchSubdomainMap,
  fetchSubmarineCables,
  fetchTorNodes,
  fetchTrackedFlightByHex,
  fetchWeatherRadarMeta,
  fetchWindyCameras,
  fetchWorldWeather,
  searchWorldPlaces,
  sendTelegramAlert,
} from './lib/api';
import { haversineKm, parseTleText, predictIssPasses, propagateSatelliteAt, type ParsedTle } from './lib/geo';
import { parseNmapXml } from './lib/nmapParser';
import {
  fetchSupabaseAssets,
  fetchSupabaseCameras,
  getCurrentUser,
  isSupabaseConfigured,
  queryPostgisNearby,
  saveAssetToSupabase,
  saveCameraToSupabase,
  subscribeRealtimeCyberEvents,
  supabase,
} from './lib/supabase';
import { DEFAULT_PUBLIC_CAMERAS, FLY_PRESETS, INITIAL_STARTER_ASSETS } from './data/presets';
import type {
  AppUpdateInfo,
  AssetDiff,
  AssetSnapshot,
  BaseMapMode,
  CameraFeed,
  CisaKevItem,
  CorrelationContext,
  CorrelationMatch,
  CustomNoteMarker,
  CyberEvent,
  EarthquakeEvent,
  FavoriteCity,
  FirmsHotspot,
  FlightAircraft,
  FlyToTarget,
  GdeltNewsEvent,
  GeofenceZone,
  GpsJamZone,
  IntegrationSettings,
  InternetOutage,
  IssPassPrediction,
  KiwiSdrStation,
  LandingPointEntity,
  LayerKey,
  MarketSnapshot,
  MonitoredAsset,
  MyLocationInfo,
  NaturalEvent,
  PhishingCheckResult,
  PlaceSearchResult,
  RadioStation,
  RocketLaunchEntity,
  RulerPoint,
  SatelliteEntity,
  SelectedEntity,
  ServiceStatusItem,
  ShaderMode,
  ShipVessel,
  SocAlert,
  SpaceWeatherData,
  SubdomainNode,
  SubmarineCable,
  TorNodeEntity,
  TrackTarget,
  WeatherStation,
} from './types/geoeye';

const LS_ASSETS_KEY = 'geoeye_f3nix_assets_v2';
const LS_CAMERAS_KEY = 'geoeye_f3nix_cameras_v2';
const LS_GEOFENCES_KEY = 'geoeye_f3nix_geofences_v1';
const LS_SETTINGS_KEY = 'geoeye_f3nix_settings_v1';
const LS_NOTES_KEY = 'geoeye_f3nix_notes_v1';
const LS_WELCOME_KEY = 'ojo_f3nix_welcome_seen_v1';
const LS_FAV_CITIES_KEY = 'ojo_f3nix_favorite_cities_v1';

const DEFAULT_FAVORITE_CITIES: FavoriteCity[] = [
  { id: 'fav-bsas', city: 'Buenos Aires', country: 'Argentina', lat: -34.6037, lon: -58.3816 },
  { id: 'fav-cba', city: 'Córdoba', country: 'Argentina', lat: -31.4201, lon: -64.1888 },
  { id: 'fav-mad', city: 'Madrid', country: 'España', lat: 40.4168, lon: -3.7038 },
];

const DEFAULT_SETTINGS: IntegrationSettings = {
  telegramBotToken: '',
  telegramChatId: '',
  telegramAutoAlerts: false,
  windyApiKey: '',
  cesiumIonToken: '',
  soundEnabled: false,
  autoScanFlights: true,
  autoMonitorAssets: false,
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadSavedAssets(): MonitoredAsset[] {
  const parsed = loadJson<MonitoredAsset[]>(LS_ASSETS_KEY, INITIAL_STARTER_ASSETS);
  return Array.isArray(parsed) ? parsed : INITIAL_STARTER_ASSETS;
}

function loadSavedCameras(): CameraFeed[] {
  const parsed = loadJson<CameraFeed[]>(LS_CAMERAS_KEY, DEFAULT_PUBLIC_CAMERAS);
  if (!Array.isArray(parsed)) return DEFAULT_PUBLIC_CAMERAS;
  const customCams = parsed.filter((c) => !c.is_public);
  return [...customCams, ...DEFAULT_PUBLIC_CAMERAS];
}

function playTacticalPing() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.22);
  } catch {
    // Ignore autoplay restriction
  }
}

function computeAssetDiff(prev: MonitoredAsset, next: MonitoredAsset): AssetDiff {
  const prevPorts = new Set(prev.open_ports);
  const nextPorts = new Set(next.open_ports);
  const prevCves = new Set(prev.cves);
  const nextCves = new Set(next.cves);
  return {
    addedPorts: next.open_ports.filter((p) => !prevPorts.has(p)),
    removedPorts: prev.open_ports.filter((p) => !nextPorts.has(p)),
    addedCves: next.cves.filter((c) => !prevCves.has(c)),
    removedCves: prev.cves.filter((c) => !nextCves.has(c)),
    comparedTo: prev.last_scanned_at,
  };
}

export default function App() {
  const androidNative = useMemo(() => isAndroidApp(), []);
  // Visual / Globe state
  const [shaderMode, setShaderMode] = useState<ShaderMode>('standard');
  const [baseMap, setBaseMap] = useState<BaseMapMode>('satellite');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [drawerTab, setDrawerTab] = useState<'layers' | 'assets' | 'cameras' | 'tools'>('layers');

  useEffect(() => {
    notifyAndroidAppReady();
  }, []);
  const [flyTo, setFlyTo] = useState<FlyToTarget | null>(null);
  const [cursorCoords, setCursorCoords] = useState({ lat: -34.6037, lon: -58.3816, altKm: 12500 });
  const [clockUtc, setClockUtc] = useState(() => new Date().toISOString().slice(11, 19));

  // Integraciones & Preferencias
  const [settings, setSettings] = useState<IntegrationSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJson<Partial<IntegrationSettings>>(LS_SETTINGS_KEY, {}),
  }));

  // Capas independientes: las más densas arrancan apagadas para lectura limpia sin solapamientos
  const [activeLayers, setActiveLayers] = useState<Record<LayerKey, boolean>>({
    shodan: true,
    subdomains: true,
    cameras: true,
    threats: true,
    outages: false,
    cables: true,
    landingPoints: false,
    satellites: true,
    launches: false,
    spaceWeather: false,
    flights: true,
    flightTrails: false,
    military: false,
    ships: false,
    earthquakes: true,
    eonet: true,
    gdelt: false,
    weatherRadar: false,
    dayNight: false,
    buildings3d: false,
    geofences: true,
    customNotes: true,
    torNodes: false,
    gpsJam: false,
    firmsFires: false,
    kiwiSdr: false,
  });

  // Data stores
  const [assets, setAssets] = useState<MonitoredAsset[]>(loadSavedAssets);
  const [subdomains, setSubdomains] = useState<SubdomainNode[]>([]);
  const [cameras, setCameras] = useState<CameraFeed[]>(loadSavedCameras);
  const [pinnedCameraIds, setPinnedCameraIds] = useState<string[]>([]);
  const [threats, setThreats] = useState<CyberEvent[]>([]);
  const [outages, setOutages] = useState<InternetOutage[]>([]);
  const [gdeltEvents, setGdeltEvents] = useState<GdeltNewsEvent[]>([]);
  const [cisaKev, setCisaKev] = useState<CisaKevItem[]>([]);
  const [torNodes, setTorNodes] = useState<TorNodeEntity[]>([]);
  const [gpsJamZones, setGpsJamZones] = useState<GpsJamZone[]>([]);
  const [gpsJamDate, setGpsJamDate] = useState('');
  const [firmsFires, setFirmsFires] = useState<FirmsHotspot[]>([]);
  const [kiwiSdrStations, setKiwiSdrStations] = useState<KiwiSdrStation[]>([]);
  const [serviceStatus, setServiceStatus] = useState<ServiceStatusItem[]>([]);
  const [phishingInput, setPhishingInput] = useState('');
  const [phishingResult, setPhishingResult] = useState<PhishingCheckResult | null>(null);
  const [isCheckingPhishing, setIsCheckingPhishing] = useState(false);
  const [issPasses, setIssPasses] = useState<IssPassPrediction[]>([]);
  const [issPassLabel, setIssPassLabel] = useState('Buenos Aires');
  const [tvMode, setTvMode] = useState(false);
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [markets, setMarkets] = useState<MarketSnapshot | null>(null);
  const [camFilter, setCamFilter] = useState<'all' | 'ar' | 'na' | 'eu' | 'asia' | 'video' | 'space'>('all');
  const [camSearch, setCamSearch] = useState('');
  const [camZapping, setCamZapping] = useState(false);
  const zapIdxRef = useRef(0);
  const filteredCamerasRef = useRef<CameraFeed[]>([]);
  const [quakeRegion, setQuakeRegion] = useState<'latam' | 'world'>('latam');
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => {
    try {
      if (new URLSearchParams(window.location.search).has('lat')) return false;
      return localStorage.getItem(LS_WELCOME_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [securityCheckOpen, setSecurityCheckOpen] = useState(false);
  const [myCityOpen, setMyCityOpen] = useState(false);
  const [myCityLoading, setMyCityLoading] = useState(false);
  const [myCityLoc, setMyCityLoc] = useState<MyLocationInfo | null>(null);
  const [myCityWeather, setMyCityWeather] = useState<WeatherStation | null>(null);
  const [favoriteCities, setFavoriteCities] = useState<FavoriteCity[]>(() =>
    loadJson<FavoriteCity[]>(LS_FAV_CITIES_KEY, DEFAULT_FAVORITE_CITIES),
  );
  const [ships, setShips] = useState<ShipVessel[]>([]);
  const [cables, setCables] = useState<SubmarineCable[]>([]);
  const [landingPoints, setLandingPoints] = useState<LandingPointEntity[]>([]);
  const [launches, setLaunches] = useState<RocketLaunchEntity[]>([]);
  const [spaceWeather, setSpaceWeather] = useState<SpaceWeatherData | null>(null);
  const [satellites, setSatellites] = useState<SatelliteEntity[]>([]);
  const [flights, setFlights] = useState<FlightAircraft[]>([]);
  const [militaryFlights, setMilitaryFlights] = useState<FlightAircraft[]>([]);
  const [flightTrails, setFlightTrails] = useState<
    Record<string, { isMilitary: boolean; points: Array<{ lat: number; lon: number; altM: number }> }>
  >({});
  const [earthquakes, setEarthquakes] = useState<EarthquakeEvent[]>([]);
  const [eonetEvents, setEonetEvents] = useState<NaturalEvent[]>([]);
  const [weatherRadarTileUrl, setWeatherRadarTileUrl] = useState<string | null>(null);
  const [globalPrecipTileUrl, setGlobalPrecipTileUrl] = useState<string | null>(null);
  const [weatherStations, setWeatherStations] = useState<WeatherStation[]>([]);
  const [viewportWeather, setViewportWeather] = useState<WeatherStation | null>(null);
  const lastWeatherPtRef = useRef<{ lat: number; lon: number; ts: number }>({ lat: 0, lon: 0, ts: 0 });

  // Tactical 3D Tools state
  const [geofences, setGeofences] = useState<GeofenceZone[]>(() => loadJson<GeofenceZone[]>(LS_GEOFENCES_KEY, []));
  const [customNotes, setCustomNotes] = useState<CustomNoteMarker[]>(() =>
    loadJson<CustomNoteMarker[]>(LS_NOTES_KEY, []),
  );
  const [newFenceName, setNewFenceName] = useState('Mi Perímetro');
  const [newFenceRadius, setNewFenceRadius] = useState(150);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteBody, setNewNoteBody] = useState('');
  const [rulerPoints, setRulerPoints] = useState<RulerPoint[]>([]);
  const [interactionMode, setInteractionMode] = useState<'normal' | 'ruler' | 'geofence' | 'note'>('normal');
  const [trackTarget, setTrackTarget] = useState<TrackTarget | null>(null);
  const [trackCameraMode, setTrackCameraMode] = useState<'top' | 'chase'>('top');
  const [trackedFlightLive, setTrackedFlightLive] = useState<FlightAircraft | null>(null);
  const [trackedFlightTrail, setTrackedFlightTrail] = useState<Array<{ lat: number; lon: number; altM: number }>>([]);
  const [trackLastSyncTs, setTrackLastSyncTs] = useState<number>(0);
  const [subdomainInput, setSubdomainInput] = useState('');

  // Buscador Global, Buscador Vuelos, Patrulla, Radio y Captura PNG
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<PlaceSearchResult[]>([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [flightSearchQuery, setFlightSearchQuery] = useState('');
  const [patrolActive, setPatrolActive] = useState(false);
  const patrolIndexRef = useRef(0);
  const [radioOpen, setRadioOpen] = useState(false);
  const [activeRadio, setActiveRadio] = useState<RadioStation | null>(null);
  const [radioPlaying, setRadioPlaying] = useState(false);
  const [radioVolume, setRadioVolume] = useState(0.7);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const captureGlobeRef = useRef<(() => string | null) | null>(null);

  const parsedTlesRef = useRef<ParsedTle[]>([]);
  const lastFlightCenterRef = useRef<{ lat: number; lon: number; ts: number }>({
    lat: -34.6037,
    lon: -58.3816,
    ts: 0,
  });
  const sentTelegramIdsRef = useRef<Set<string>>(new Set());

  // Interaction & modals
  const [selected, setSelected] = useState<SelectedEntity | null>(null);
  const [correlation, setCorrelation] = useState<CorrelationContext | null>(null);
  const [rightTab, setRightTab] = useState<'inspector' | 'correlation'>('inspector');
  const [opsWallOpen, setOpsWallOpen] = useState(false);
  const [edgeAiOpen, setEdgeAiOpen] = useState(false);
  const [edgeAiUrl, setEdgeAiUrl] = useState<string | undefined>(undefined);
  const [supabaseModalOpen, setSupabaseModalOpen] = useState(false);
  const [integrationsOpen, setIntegrationsOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  // Shodan quick-audit state
  const [scanInput, setScanInput] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [isRefreshingFeeds, setIsRefreshingFeeds] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'ok' | 'err' } | null>(null);

  const showToast = useCallback((text: string, tone: 'info' | 'ok' | 'err' = 'info') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Persistence
  useEffect(() => {
    try {
      localStorage.setItem(LS_ASSETS_KEY, JSON.stringify(assets));
    } catch {}
  }, [assets]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_CAMERAS_KEY, JSON.stringify(cameras.filter((c) => !c.is_public)));
    } catch {}
  }, [cameras]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_GEOFENCES_KEY, JSON.stringify(geofences));
    } catch {}
  }, [geofences]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
    } catch {}
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_NOTES_KEY, JSON.stringify(customNotes));
    } catch {}
  }, [customNotes]);

  // Radio audio playback controller
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = radioVolume;
  }, [radioVolume]);

  const handlePlayRadio = useCallback(
    (station: RadioStation) => {
      setActiveRadio(station);
      const audio = audioRef.current;
      if (!audio) return;
      audio.src = station.streamUrl;
      audio.volume = radioVolume;
      audio
        .play()
        .then(() => {
          setRadioPlaying(true);
          showToast(`📻 Sonando en vivo: ${station.name}`, 'ok');
        })
        .catch(() => {
          setRadioPlaying(false);
          showToast(`No se pudo conectar a "${station.name}". Probá otra emisora.`, 'err');
        });
    },
    [radioVolume, showToast],
  );

  const handleStopRadio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    setRadioPlaying(false);
    setActiveRadio(null);
  }, []);

  // Live UTC + Local clock tick
  useEffect(() => {
    const id = setInterval(() => {
      const now = new Date();
      setClockUtc(now.toISOString().slice(11, 19));
      setNowTs(now.getTime());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Salir del Modo TV con tecla Escape
  useEffect(() => {
    if (!tvMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTvMode(false);
        setPatrolActive(false);
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tvMode]);

  // Leer enlace compartido (?lat=&lon=&alt=&shader=&cam=) al abrir Ojo F3nix
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const qLat = Number(sp.get('lat'));
      const qLon = Number(sp.get('lon'));
      const qAlt = Number(sp.get('alt'));
      const qShader = sp.get('shader') as ShaderMode | null;
      if (qShader && ['standard', 'nvg', 'flir', 'crt'].includes(qShader)) {
        setShaderMode(qShader);
      }
      if (Number.isFinite(qLat) && Number.isFinite(qLon) && sp.has('lat') && sp.has('lon')) {
        const heightM = Number.isFinite(qAlt) && qAlt > 0 ? qAlt * 1000 : 180_000;
        setTimeout(() => {
          setFlyTo({ lat: qLat, lon: qLon, height: heightM, pitchDeg: -75, nonce: Date.now() });
          fetchPointWeather(qLat, qLon).then((st) => st && setViewportWeather(st)).catch(() => {});
        }, 1200);
      }
    } catch {}
  }, []);

  // Chequeo automático de actualizaciones en GitHub Releases (silencioso al abrir)
  const handleCheckUpdate = useCallback(
    async (manual = false) => {
      setIsCheckingUpdate(true);
      const info = await checkAppUpdate(manual);
      setIsCheckingUpdate(false);
      if (info) {
        setUpdateInfo(info);
        if (manual) {
          if (info.updateAvailable) {
            setUpdateModalOpen(true);
          } else {
            showToast(`✓ Ojo F3nix v${info.currentVersion} está actualizado al día.`, 'ok');
          }
        }
      } else if (manual) {
        showToast('No se pudo consultar GitHub Releases. Verificá tu conexión.', 'err');
      }
    },
    [showToast],
  );

  useEffect(() => {
    const t = setTimeout(() => {
      handleCheckUpdate(false);
    }, 3500);
    return () => clearTimeout(t);
  }, [handleCheckUpdate]);

  const triggerFlyTo = useCallback((lat: number, lon: number, height = 140_000, pitchDeg = -89) => {
    setTrackTarget(null);
    setFlyTo({ lat, lon, height, pitchDeg, nonce: Date.now() + Math.random() });
  }, []);

  // Load core live feeds
  const refreshAllFeeds = useCallback(async (flightLat = -34.6037, flightLon = -58.3816) => {
    setIsRefreshingFeeds(true);
    try {
      const [eqs, eonet, satRes, flRes, cableRes, threatRes, dotCamRes, newsRes, kevRes, swRes, svcRes, mktRes] = await Promise.all([
        fetchEarthquakes().catch(() => []),
        fetchEonetEvents().catch(() => []),
        fetchSatelliteTles().catch(() => ({ tle: '', source: 'error' })),
        fetchFlights(flightLat, flightLon, 220).catch(() => ({ flights: [], source: 'error' })),
        fetchSubmarineCables().catch(() => ({ cables: [], source: 'error' })),
        fetchCyberThreats().catch(() => ({ events: [], source: 'error' })),
        fetchDotCameras().catch(() => ({ cameras: [], source: 'error' })),
        fetchGdeltEvents().catch(() => ({ events: [], source: 'error' })),
        fetchCisaKev().catch(() => ({ items: [], total: 0 })),
        fetchSpaceWeather().catch(() => null),
        fetchServiceStatus().catch(() => []),
        fetchMarketsSnapshot().catch(() => null),
      ]);

      setEarthquakes(eqs);
      setEonetEvents(eonet);
      setFlights(flRes.flights);
      setCables(cableRes.cables);
      setThreats(threatRes.events);
      setGdeltEvents(newsRes.events);
      setCisaKev(kevRes.items);
      if (swRes) setSpaceWeather(swRes);
      if (svcRes.length > 0) setServiceStatus(svcRes);
      if (mktRes) setMarkets(mktRes);

      if (dotCamRes.cameras.length > 0) {
        setCameras((prev) => {
          const ownCams = prev.filter((c) => !c.is_public);
          const windyCams = prev.filter((c) => c.id.startsWith('windy-'));
          return [...ownCams, ...windyCams, ...dotCamRes.cameras, ...DEFAULT_PUBLIC_CAMERAS];
        });
        setPinnedCameraIds((prev) => {
          if (prev.length > 0) return prev;
          const laCam = dotCamRes.cameras.find((c) => c.id.startsWith('dot-la-'));
          const londonMp4 = dotCamRes.cameras.find((c) => c.id.startsWith('dot-tfl-'));
          const sgCam = dotCamRes.cameras.find((c) => c.id.startsWith('sg-lta-'));
          const hkOrEsCam =
            dotCamRes.cameras.find((c) => c.id.startsWith('hk-td-')) ||
            dotCamRes.cameras.find((c) => c.id.startsWith('dgt-es-'));
          return [laCam?.id, londonMp4?.id, sgCam?.id, hkOrEsCam?.id].filter((x): x is string => Boolean(x));
        });
      }

      if (satRes.tle) {
        const parsed = parseTleText(satRes.tle, 24);
        parsedTlesRef.current = parsed;
        const now = new Date();
        const propagated = parsed
          .map((t) => propagateSatelliteAt(t, now, t.featured))
          .filter((s): s is SatelliteEntity => Boolean(s));
        setSatellites(propagated);
        const issTle = parsed.find((t) => t.name.toUpperCase().includes('ISS'));
        if (issTle) {
          setIssPasses(predictIssPasses(issTle, flightLat, flightLon, 48, 4));
        }
      }
    } finally {
      setIsRefreshingFeeds(false);
    }
  }, []);

  // Lazy-load optional heavy layers ONLY when user turns them ON (zero wasted bandwidth or clutter!)
  useEffect(() => {
    if (activeLayers.military && militaryFlights.length === 0) {
      fetchMilitaryFlights().then((r) => setMilitaryFlights(r.flights)).catch(() => {});
    }
  }, [activeLayers.military, militaryFlights.length]);

  useEffect(() => {
    if (activeLayers.weatherRadar) {
      if (!globalPrecipTileUrl) {
        fetchWeatherRadarMeta()
          .then((r) => {
            setWeatherRadarTileUrl(r.tileUrl);
            setGlobalPrecipTileUrl(r.globalPrecipUrl);
          })
          .catch(() => {});
      }
      if (weatherStations.length === 0) {
        fetchWorldWeather().then(setWeatherStations).catch(() => {});
      }
      fetchPointWeather(cursorCoords.lat, cursorCoords.lon)
        .then((st) => {
          if (st) setViewportWeather(st);
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.weatherRadar]);

  useEffect(() => {
    if (activeLayers.outages && outages.length === 0) {
      fetchInternetOutages().then((r) => setOutages(r.outages)).catch(() => {});
    }
  }, [activeLayers.outages, outages.length]);

  useEffect(() => {
    if (activeLayers.gdelt && gdeltEvents.length === 0) {
      fetchGdeltEvents().then((r) => setGdeltEvents(r.events)).catch(() => {});
    }
  }, [activeLayers.gdelt, gdeltEvents.length]);

  useEffect(() => {
    if (activeLayers.ships && ships.length === 0) {
      fetchShipsAis().then((r) => setShips(r.ships)).catch(() => {});
    }
  }, [activeLayers.ships, ships.length]);

  useEffect(() => {
    if (activeLayers.landingPoints && landingPoints.length === 0) {
      fetchLandingPoints().then(setLandingPoints).catch(() => {});
    }
  }, [activeLayers.landingPoints, landingPoints.length]);

  useEffect(() => {
    if (activeLayers.launches && launches.length === 0) {
      fetchRocketLaunches().then(setLaunches).catch(() => {});
    }
  }, [activeLayers.launches, launches.length]);

  useEffect(() => {
    if (activeLayers.spaceWeather && !spaceWeather) {
      fetchSpaceWeather().then((sw) => {
        if (sw) setSpaceWeather(sw);
      }).catch(() => {});
    }
  }, [activeLayers.spaceWeather, spaceWeather]);

  useEffect(() => {
    if (activeLayers.torNodes && torNodes.length === 0) {
      fetchTorNodes().then(setTorNodes).catch(() => {});
    }
  }, [activeLayers.torNodes, torNodes.length]);

  useEffect(() => {
    if (activeLayers.gpsJam && gpsJamZones.length === 0) {
      fetchGpsJamZones()
        .then((r) => {
          setGpsJamZones(r.zones);
          setGpsJamDate(r.date);
        })
        .catch(() => {});
    }
  }, [activeLayers.gpsJam, gpsJamZones.length]);

  useEffect(() => {
    if (activeLayers.firmsFires && firmsFires.length === 0) {
      fetchFirmsFires().then((r) => setFirmsFires(r.fires)).catch(() => {});
    }
  }, [activeLayers.firmsFires, firmsFires.length]);

  useEffect(() => {
    if (activeLayers.kiwiSdr && kiwiSdrStations.length === 0) {
      fetchKiwiSdr().then((r) => setKiwiSdrStations(r.stations)).catch(() => {});
    }
  }, [activeLayers.kiwiSdr, kiwiSdrStations.length]);

  // Cargar hora local + clima inicial de Buenos Aires al arrancar
  useEffect(() => {
    fetchPointWeather(-34.6037, -58.3816)
      .then((st) => {
        if (st) setViewportWeather(st);
      })
      .catch(() => {});
  }, []);

  // Acumular rastros 3D de vuelos en tiempo real
  useEffect(() => {
    const combined = [
      ...flights.map((f) => ({ ...f, isMilitary: false })),
      ...militaryFlights.map((f) => ({ ...f, isMilitary: true })),
    ];
    if (combined.length === 0) return;
    setFlightTrails((prev) => {
      const next = { ...prev };
      combined.forEach((f) => {
        const key = f.hex;
        const altM = Math.max(800, f.alt_ft * 0.3048);
        const existing = next[key];
        if (!existing) {
          next[key] = { isMilitary: Boolean(f.isMilitary), points: [{ lat: f.lat, lon: f.lon, altM }] };
          return;
        }
        const last = existing.points[existing.points.length - 1];
        if (!last || haversineKm(last.lat, last.lon, f.lat, f.lon) >= 0.4) {
          next[key] = {
            isMilitary: Boolean(f.isMilitary),
            points: [...existing.points, { lat: f.lat, lon: f.lon, altM }].slice(-25),
          };
        }
      });
      const keys = Object.keys(next);
      if (keys.length > 220) {
        keys.slice(0, keys.length - 220).forEach((k) => delete next[k]);
      }
      return next;
    });
  }, [flights, militaryFlights]);

  // Modo Zapping Mundial de Cámaras (respeta el buscador/filtro activo, o rota cámaras de video en vivo cada 18s)
  useEffect(() => {
    if (!camZapping || cameras.length === 0) return;
    const activeFiltered = filteredCamerasRef.current;
    const isFiltered = Boolean(camSearch.trim()) || camFilter !== 'all';
    const basePool = isFiltered && activeFiltered.length > 0 ? activeFiltered : cameras;
    const curated = isFiltered
      ? basePool
      : basePool.filter(
          (c) =>
            c.stream_type === 'mp4' ||
            c.stream_type === 'hls' ||
            c.stream_type === 'youtube',
        );
    const pool = curated.length > 0 ? curated : basePool;
    const visitCam = () => {
      const cam = pool[zapIdxRef.current % pool.length];
      zapIdxRef.current += 1;
      if (!cam) return;
      setActiveLayers((p) => ({ ...p, cameras: true }));
      setSelected({ kind: 'camera', data: cam });
      setRightTab('inspector');
      triggerFlyTo(cam.lat, cam.lon, 8500, -55);
    };
    visitCam();
    const id = setInterval(visitCam, 18_000);
    return () => clearInterval(id);
  }, [camZapping, cameras, camFilter, camSearch, triggerFlyTo]);

  // Cargar clima actual + 24 hs + 7 días + ISS + vuelos de cualquier ciudad del mundo
  const handleOpenCityWeather = useCallback(
    async (target: { city: string; country: string; lat: number; lon: number; ip?: string | null }) => {
      setMyCityOpen(true);
      setMyCityLoading(true);
      setMyCityLoc({
        city: target.city,
        country: target.country,
        lat: target.lat,
        lon: target.lon,
        ip: target.ip ?? null,
      });
      try {
        triggerFlyTo(target.lat, target.lon, 110_000, -70);
        lastFlightCenterRef.current = { lat: target.lat, lon: target.lon, ts: Date.now() };

        const [wx, flRes] = await Promise.all([
          fetchPointWeather(target.lat, target.lon).catch(() => null),
          fetchFlights(target.lat, target.lon, 220).catch(() => ({ flights: [], source: 'error' })),
        ]);
        if (wx) {
          const namedWx = { ...wx, city: target.city, country: target.country };
          setMyCityWeather(namedWx);
          setViewportWeather(namedWx);
        }
        if (flRes.flights.length > 0) setFlights(flRes.flights);

        const issTle = parsedTlesRef.current.find((t) => t.name.toUpperCase().includes('ISS'));
        if (issTle) {
          setIssPasses(predictIssPasses(issTle, target.lat, target.lon, 48, 4));
          setIssPassLabel(target.city);
        }
      } finally {
        setMyCityLoading(false);
      }
    },
    [triggerFlyTo],
  );

  // Botón "Mi Ciudad": detecta ubicación actual y carga Clima 7 días + resumen personalizado
  const handleOpenMyCity = useCallback(async () => {
    setMyCityOpen(true);
    setMyCityLoading(true);
    try {
      const loc = (await fetchMyLocation()) || {
        city: 'Buenos Aires',
        country: 'Argentina',
        lat: -34.6037,
        lon: -58.3816,
        ip: null,
      };
      await handleOpenCityWeather(loc);
    } catch {
      setMyCityLoading(false);
    }
  }, [handleOpenCityWeather]);

  const handleToggleFavoriteCity = useCallback(
    (target: { city: string; country: string; lat: number; lon: number }) => {
      setFavoriteCities((prev) => {
        const exists = prev.some(
          (f) => Math.abs(f.lat - target.lat) < 0.08 && Math.abs(f.lon - target.lon) < 0.08,
        );
        const next = exists
          ? prev.filter((f) => !(Math.abs(f.lat - target.lat) < 0.08 && Math.abs(f.lon - target.lon) < 0.08))
          : [
              {
                id: `fav-${Date.now()}`,
                city: target.city,
                country: target.country,
                lat: target.lat,
                lon: target.lon,
              },
              ...prev,
            ].slice(0, 8);
        try {
          localStorage.setItem(LS_FAV_CITIES_KEY, JSON.stringify(next));
        } catch {}
        showToast(exists ? `Quitada "${target.city}" de favoritas` : `⭐ "${target.city}" guardada en tus favoritas`, 'ok');
        return next;
      });
    },
    [showToast],
  );

  const handleFlyWithRadar = useCallback(
    (lat: number, lon: number, city: string) => {
      setActiveLayers((prev) => ({ ...prev, weatherRadar: true }));
      triggerFlyTo(lat, lon, 260_000, -75);
      showToast(`🌧️ Radar meteorológico activado sobre ${city}`, 'ok');
    },
    [triggerFlyTo, showToast],
  );

  // Sismo más cercano para Mi Ciudad
  const nearestMyCityQuake = useMemo(() => {
    if (!myCityLoc || earthquakes.length === 0) return null;
    let best: { eq: EarthquakeEvent; distKm: number } | null = null;
    for (const eq of earthquakes) {
      const d = haversineKm(myCityLoc.lat, myCityLoc.lon, eq.lat, eq.lon);
      if (!best || d < best.distKm) best = { eq, distKm: d };
    }
    return best && best.distKm <= 2500 ? best : null;
  }, [myCityLoc, earthquakes]);

  // Lista ordenada para "¿Tembló recién?" (Sudamérica/LatAm o Mundo)
  const recentQuakesList = useMemo(() => {
    const filtered =
      quakeRegion === 'latam'
        ? earthquakes.filter((e) => e.lat <= 33 && e.lat >= -58 && e.lon >= -118 && e.lon <= -34)
        : earthquakes;
    return [...filtered].sort((a, b) => b.time - a.time).slice(0, 6);
  }, [earthquakes, quakeRegion]);

  // Filtro amigable + buscador instantáneo de cámaras por ciudad, país, calle o red
  const filteredCameras = useMemo(() => {
    const norm = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    const q = norm(camSearch.trim());
    return cameras.filter((cam) => {
      const text = norm(`${cam.name} ${cam.city} ${cam.country} ${cam.source_network || ''} ${cam.description || ''}`);
      if (q && !text.includes(q)) return false;
      if (camFilter === 'all') return true;
      if (camFilter === 'ar') {
        return /argentina|buenos aires|san bernardo|necochea|playa|mar del plata|bariloche|ushuaia|mendoza|cordoba|chile|santiago|uruguay|montevideo|punta del este|brasil|brazil|rio de janeiro|sao paulo|mexico|cancun|colombia|peru|latam/.test(text);
      }
      if (camFilter === 'na') {
        return /ee\. uu\.|usa|los angeles|san francisco|san diego|california|seattle|washington|austin|miami|florida|las vegas|nevada|atlanta|georgia|nueva york|times square|calgary|vancouver|british columbia|canada/.test(text);
      }
      if (camFilter === 'eu') {
        return /espana|madrid|barcelona|valencia|sevilla|malaga|bilbao|dgt|londres|reino unido|uk|venecia|italia|roma|milan|francia|paris|suiza|alpes|alemania|austria|paises bajos|amsterdam|portugal|islandia|reikiavik|finlandia|helsinki|tampere|laponia|europa/.test(text);
      }
      if (camFilter === 'asia') {
        return /tokio|japon|fuji|osaka|singapur|hong kong|shibuya|kowloon|corea|seul|australia|sidney|nueva zelanda|dubai|emiratos|sudafrica|asia|oceania/.test(text);
      }
      if (camFilter === 'video') {
        return cam.stream_type === 'hls' || cam.stream_type === 'mp4' || cam.stream_type === 'youtube';
      }
      return /iss|nasa|espacio|orbital|space/.test(text);
    });
  }, [cameras, camFilter, camSearch]);

  useEffect(() => {
    filteredCamerasRef.current = filteredCameras;
  }, [filteredCameras]);

  const dismissWelcome = useCallback((dontShowAgain: boolean) => {
    if (dontShowAgain) {
      try {
        localStorage.setItem(LS_WELCOME_KEY, '1');
      } catch {}
    }
    setWelcomeOpen(false);
  }, []);

  // Modo Patrulla Automática (Auto-Tour)
  useEffect(() => {
    if (!patrolActive) return;
    const stops = [
      ...FLY_PRESETS.filter((p) => p.id !== 'global').map((p) => ({
        label: p.shortLabel,
        lat: p.lat,
        lon: p.lon,
        height: p.height,
      })),
    ];
    const visitNext = () => {
      const stop = stops[patrolIndexRef.current % stops.length];
      patrolIndexRef.current += 1;
      if (stop) {
        setTrackTarget(null);
        setFlyTo({ lat: stop.lat, lon: stop.lon, height: stop.height, pitchDeg: -72, nonce: Date.now() + Math.random() });
      }
    };
    visitNext();
    const id = setInterval(visitNext, 20_000);
    return () => clearInterval(id);
  }, [patrolActive]);

  // Initial load + periodic satellite propagation + flight refresh
  useEffect(() => {
    refreshAllFeeds();
    if (loadSavedAssets().length === 0) {
      Promise.allSettled([
        auditShodanTarget('1.1.1.1', 'Cloudflare DNS (1.1.1.1)', 'dns'),
        auditShodanTarget('cloudflare.com', 'cloudflare.com', 'cloud'),
      ]).then((results) => {
        const liveAssets = results
          .filter((r): r is PromiseFulfilledResult<MonitoredAsset> => r.status === 'fulfilled')
          .map((r) => r.value);
        if (liveAssets.length > 0) {
          setAssets((prev) => (prev.length === 0 ? liveAssets : prev));
        }
      });
    }

    const satInterval = setInterval(() => {
      if (parsedTlesRef.current.length === 0) return;
      const now = new Date();
      const propagated = parsedTlesRef.current
        .map((t) => propagateSatelliteAt(t, now, t.featured))
        .filter((s): s is SatelliteEntity => Boolean(s));
      if (propagated.length > 0) setSatellites(propagated);
    }, 4000);

    const flightInterval = setInterval(() => {
      const { lat, lon } = lastFlightCenterRef.current;
      fetchFlights(lat, lon, 220)
        .then((res) => {
          if (res.flights.length > 0) setFlights(res.flights);
        })
        .catch(() => {});
      if (activeLayers.military) {
        fetchMilitaryFlights().then((r) => {
          if (r.flights.length > 0) setMilitaryFlights(r.flights);
        }).catch(() => {});
      }
    }, 30_000);

    return () => {
      clearInterval(satInterval);
      clearInterval(flightInterval);
    };
  }, [refreshAllFeeds, activeLayers.military]);

  // Auto-scan flights + live viewport weather & exact local timezone on globe move
  const handleViewportMove = useCallback(
    (coords: { lat: number; lon: number; altKm: number }) => {
      const now = Date.now();
      if (coords.altKm < 5500) {
        const wPrev = lastWeatherPtRef.current;
        if (now - wPrev.ts > 4500 && haversineKm(wPrev.lat, wPrev.lon, coords.lat, coords.lon) > 80) {
          lastWeatherPtRef.current = { lat: coords.lat, lon: coords.lon, ts: now };
          fetchPointWeather(coords.lat, coords.lon)
            .then((st) => {
              if (st) setViewportWeather(st);
            })
            .catch(() => {});
        }
      }
      if (!settings.autoScanFlights || !activeLayers.flights) return;
      if (coords.altKm > 2500) return;
      const prev = lastFlightCenterRef.current;
      if (now - prev.ts < 5500) return;
      if (haversineKm(prev.lat, prev.lon, coords.lat, coords.lon) < 160) return;
      lastFlightCenterRef.current = { lat: coords.lat, lon: coords.lon, ts: now };
      fetchFlights(coords.lat, coords.lon, 220)
        .then((res) => {
          if (res.flights.length > 0) setFlights(res.flights);
        })
        .catch(() => {});
    },
    [settings.autoScanFlights, activeLayers.flights, activeLayers.weatherRadar],
  );

  // Supabase Auth & Realtime
  const syncFromSupabase = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const [remoteAssets, remoteCams] = await Promise.all([fetchSupabaseAssets(), fetchSupabaseCameras()]);
    if (remoteAssets && remoteAssets.length > 0) setAssets(remoteAssets);
    if (remoteCams && remoteCams.length > 0) setCameras((prev) => [...remoteCams, ...prev.filter((c) => c.id.startsWith('dot-'))]);
    showToast('Sincronizado con Supabase PostGIS', 'ok');
  }, [showToast]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    getCurrentUser().then((u) => {
      setUser(u);
      syncFromSupabase();
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    const unsubscribeRealtime = subscribeRealtimeCyberEvents((newEv) => {
      setThreats((prev) => [newEv, ...prev].slice(0, 30));
      showToast(`Honeypot Realtime: ${newEv.source_ip} -> puerto ${newEv.dest_port}`, 'err');
    });
    return () => {
      listener.subscription.unsubscribe();
      unsubscribeRealtime();
    };
  }, [syncFromSupabase, showToast]);

  // Helper Telegram notifier
  const notifyTelegramSafe = useCallback(
    (alertId: string, htmlMsg: string) => {
      if (!settings.telegramAutoAlerts || !settings.telegramBotToken || !settings.telegramChatId) return;
      if (sentTelegramIdsRef.current.has(alertId)) return;
      sentTelegramIdsRef.current.add(alertId);
      sendTelegramAlert(settings.telegramBotToken, settings.telegramChatId, htmlMsg).catch(() => {});
    },
    [settings.telegramAutoAlerts, settings.telegramBotToken, settings.telegramChatId],
  );

  // Shodan audit with History + Diff ("Antes vs Ahora")
  const handleAuditTarget = useCallback(
    async (rawTarget: string, silent = false) => {
      const target = rawTarget.trim();
      if (!target) return;
      if (!silent) {
        setIsScanning(true);
        showToast(`Auditando ${target} (Shodan + TLS + RDAP + DNS + Headers)...`, 'info');
      }
      try {
        const scanned = await auditShodanTarget(target);
        let enrichedAsset: MonitoredAsset = scanned;

        setAssets((prev) => {
          const existing = prev.find((a) => a.ip_address === scanned.ip_address || a.target === scanned.target);
          if (existing) {
            const snap: AssetSnapshot = {
              scanned_at: existing.last_scanned_at,
              open_ports: existing.open_ports,
              cves: existing.cves,
              risk_level: existing.risk_level,
            };
            const diff = computeAssetDiff(existing, scanned);
            enrichedAsset = {
              ...scanned,
              history: [snap, ...(existing.history ?? [])].slice(0, 10),
              last_diff: diff,
            };
            if (diff.addedPorts.length > 0 || diff.addedCves.length > 0) {
              if (settings.soundEnabled) playTacticalPing();
              notifyTelegramSafe(
                `diff-${scanned.ip_address}-${diff.addedPorts.join(',')}-${diff.addedCves.join(',')}`,
                `🚨 <b>Ojo F3nix · Cambio en ${scanned.target}</b>\nIP: <code>${scanned.ip_address}</code>\nPuertos nuevos: ${diff.addedPorts.join(', ') || 'ninguno'}\nCVEs nuevos: ${diff.addedCves.join(', ') || 'ninguno'}`,
              );
            }
          } else {
            enrichedAsset = {
              ...scanned,
              history: [
                {
                  scanned_at: scanned.last_scanned_at,
                  open_ports: scanned.open_ports,
                  cves: scanned.cves,
                  risk_level: scanned.risk_level,
                },
              ],
              last_diff: null,
            };
          }
          const filtered = prev.filter((a) => a.ip_address !== scanned.ip_address);
          return [enrichedAsset, ...filtered];
        });

        if (!silent) {
          setActiveLayers((prev) => ({ ...prev, shodan: true }));
          setSelected({ kind: 'asset', data: enrichedAsset });
          setRightTab('inspector');
          triggerFlyTo(scanned.lat, scanned.lon, 280_000);
          if (user && isSupabaseConfigured) {
            saveAssetToSupabase(enrichedAsset, user.id).catch(() => {});
          }
          showToast(
            `Auditoría lista: ${scanned.ip_address} (${scanned.open_ports.length}p, ${scanned.cves.length} CVE)`,
            scanned.cves.length > 0 ? 'err' : 'ok',
          );
        }
      } catch (err) {
        if (!silent) showToast((err as Error).message, 'err');
      } finally {
        if (!silent) setIsScanning(false);
      }
    },
    [showToast, triggerFlyTo, user, settings.soundEnabled, notifyTelegramSafe],
  );

  // Periodic continuous asset monitor (every 5 min when enabled)
  useEffect(() => {
    if (!settings.autoMonitorAssets) return;
    const id = setInterval(() => {
      assets.slice(0, 5).forEach((a) => {
        if (a.source_tag !== 'nmap-xml') {
          handleAuditTarget(a.target, true);
        }
      });
    }, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [settings.autoMonitorAssets, assets, handleAuditTarget]);

  // Subdomain 3D Infrastructure Map
  const handleMapSubdomains = useCallback(
    async (domain: string) => {
      const clean = domain.trim();
      if (!clean) return;
      setIsScanning(true);
      showToast(`Mapeando subdominios públicos de ${clean} en 3D...`, 'info');
      try {
        const res = await fetchSubdomainMap(clean);
        setSubdomains(res.nodes);
        setActiveLayers((prev) => ({ ...prev, subdomains: true }));
        if (res.nodes.length > 0) {
          triggerFlyTo(res.rootLat, res.rootLon, 3_500_000);
          showToast(`Mapeados ${res.nodes.length} subdominios de ${res.rootDomain} en el globo 3D`, 'ok');
        } else {
          showToast(`No se resolvieron subdominios públicos para ${clean}`, 'info');
        }
      } catch (e) {
        showToast((e as Error).message, 'err');
      } finally {
        setIsScanning(false);
      }
    },
    [showToast, triggerFlyTo],
  );

  // Importar reporte XML propio de Nmap
  const handleImportNmapXml = useCallback(
    async (file: File) => {
      setIsScanning(true);
      showToast(`Importando reporte Nmap XML (${file.name})...`, 'info');
      try {
        const xmlText = await file.text();
        const parsedHosts = parseNmapXml(xmlText);
        if (parsedHosts.length === 0) throw new Error('No se encontraron hosts activos en el archivo Nmap XML.');

        const importedAssets: MonitoredAsset[] = [];
        for (const host of parsedHosts.slice(0, 12)) {
          let base: MonitoredAsset | null = null;
          try {
            base = await auditShodanTarget(host.ip);
          } catch {
            base = null;
          }
          const mergedPorts = Array.from(new Set([...(base?.open_ports ?? []), ...host.openPorts])).sort((a, b) => a - b);
          const mergedCpes = Array.from(new Set([...(base?.cpes ?? []), ...host.cpes]));
          const mergedHostnames = Array.from(new Set([...host.hostnames, ...(base?.hostnames ?? [])]));

          importedAssets.push({
            id: `nmap-${host.ip}-${Date.now()}`,
            label: host.hostnames[0] ? `${host.hostnames[0]} (Nmap XML)` : `${host.ip} (Nmap XML)`,
            target: host.hostnames[0] || host.ip,
            ip_address: host.ip,
            asset_type: 'custom',
            lat: base?.lat ?? -34.6037,
            lon: base?.lon ?? -58.3816,
            city: base?.city ?? 'Reporte Nmap XML',
            country_code: base?.country_code ?? 'AR',
            org: base?.org ?? 'Importado desde Nmap XML',
            asn: base?.asn ?? null,
            open_ports: mergedPorts,
            cves: base?.cves ?? [],
            cpes: mergedCpes,
            tags: Array.from(new Set(['nmap-xml', ...(base?.tags ?? [])])),
            hostnames: mergedHostnames,
            ssl_expires_at: base?.ssl_expires_at ?? null,
            ssl_issuer: base?.ssl_issuer ?? null,
            risk_level: base && base.cves.length > 0 ? base.risk_level : host.riskLevel,
            indexed_by_shodan: base?.indexed_by_shodan,
            last_scanned_at: new Date().toISOString(),
            rdap: base?.rdap ?? null,
            dns_security: base?.dns_security ?? null,
            http_headers: base?.http_headers ?? null,
            services: host.services,
            os_guess: host.osGuess,
            source_tag: 'nmap-xml',
          });
        }

        setAssets((prev) => {
          const importedIps = new Set(importedAssets.map((a) => a.ip_address));
          return [...importedAssets, ...prev.filter((a) => !importedIps.has(a.ip_address))];
        });
        setActiveLayers((prev) => ({ ...prev, shodan: true }));
        setSelected({ kind: 'asset', data: importedAssets[0] });
        setRightTab('inspector');
        triggerFlyTo(importedAssets[0].lat, importedAssets[0].lon, 220_000);
        showToast(`Importados ${importedAssets.length} host(s) desde Nmap XML al globo 3D`, 'ok');
      } catch (err) {
        showToast((err as Error).message, 'err');
      } finally {
        setIsScanning(false);
      }
    },
    [showToast, triggerFlyTo],
  );

  // Windy Webcams loader around active area (usa clave del servidor automáticamente si el usuario no puso una propia)
  const handleLoadWindyHere = useCallback(async () => {
    showToast(`Buscando webcams Windy en vivo cerca de ${cursorCoords.lat.toFixed(2)}, ${cursorCoords.lon.toFixed(2)}...`, 'info');
    try {
      const windyCams = await fetchWindyCameras(cursorCoords.lat, cursorCoords.lon, settings.windyApiKey.trim(), 250);
      if (windyCams.length === 0) {
        showToast('No se encontraron webcams Windy en este radio (probá acercarte a otra ciudad o costa).', 'info');
        return;
      }
      setCameras((prev) => {
        const ids = new Set(windyCams.map((w) => w.id));
        return [...windyCams, ...prev.filter((c) => !ids.has(c.id))];
      });
      setActiveLayers((prev) => ({ ...prev, cameras: true }));
      showToast(`✅ Se cargaron ${windyCams.length} cámaras Windy en vivo en esta zona`, 'ok');
    } catch (e) {
      const msg = (e as Error).message || 'Error consultando Windy';
      if (/API Key/i.test(msg)) setIntegrationsOpen(true);
      showToast(msg, 'err');
    }
  }, [settings.windyApiKey, cursorCoords.lat, cursorCoords.lon, showToast]);

  // Spatial correlation across ALL live layers
  const runCorrelation = useCallback(
    async (originName: string, lat: number, lon: number, radiusKm = 250) => {
      const matches: CorrelationMatch[] = [];
      let source: 'postgis' | 'local-haversine' = 'local-haversine';

      if (isSupabaseConfigured) {
        const pg = await queryPostgisNearby(lat, lon, radiusKm);
        if (pg && pg.length > 0) {
          source = 'postgis';
          matches.push(...pg);
        }
      }

      const seenIds = new Set(matches.map((m) => `${m.entityKind}:${m.id}`));
      const pushIfNear = (
        entityKind: CorrelationMatch['entityKind'],
        id: string,
        name: string,
        tLat: number,
        tLon: number,
        detail: string,
      ) => {
        if (seenIds.has(`${entityKind}:${id}`)) return;
        const d = haversineKm(lat, lon, tLat, tLon);
        if (d <= radiusKm) {
          seenIds.add(`${entityKind}:${id}`);
          matches.push({ entityKind, id, name, distanceKm: d, lat: tLat, lon: tLon, detail });
        }
      };

      assets.forEach((a) =>
        pushIfNear('asset', a.id, a.label, a.lat, a.lon, `Shodan · ${a.open_ports.length}p · ${a.cves.length} CVE`),
      );
      cameras.forEach((c) => pushIfNear('camera', c.id, c.name, c.lat, c.lon, `Cámara · ${c.city}`));
      earthquakes.forEach((e) =>
        pushIfNear('earthquake', e.id, `Sismo M${e.magnitude.toFixed(1)}`, e.lat, e.lon, e.place),
      );
      eonetEvents.forEach((n) => pushIfNear('eonet', n.id, n.title, n.lat, n.lon, `NASA · ${n.category}`));
      flights.forEach((f) =>
        pushIfNear('flight', f.hex, `Vuelo ${f.callsign}`, f.lat, f.lon, `${f.alt_ft.toLocaleString()} ft`),
      );
      militaryFlights.forEach((f) =>
        pushIfNear('flight', `mil-${f.hex}`, `MIL ${f.callsign}`, f.lat, f.lon, `${f.aircraft_type} · ${f.alt_ft} ft`),
      );
      ships.forEach((s) => pushIfNear('ship', s.mmsi, `Buque ${s.name}`, s.lat, s.lon, `${s.shipType} · ${s.speedKt} kt`));
      outages.forEach((o) => pushIfNear('outage', o.id, `IODA ${o.entityName}`, o.lat, o.lon, o.summary));
      gdeltEvents.forEach((g) => pushIfNear('gdelt', g.id, g.title.slice(0, 48), g.lat, g.lon, g.locationName));
      threats.forEach((t) =>
        pushIfNear('threat', t.id, `Amenaza ${t.source_ip}`, t.source_lat, t.source_lon, t.payload_summary),
      );

      matches.sort((a, b) => a.distanceKm - b.distanceKm);
      setCorrelation({ originName, lat, lon, radiusKm, matches: matches.slice(0, 25), source });
      setRightTab('correlation');
      triggerFlyTo(lat, lon, Math.max(220_000, radiusKm * 4500));
    },
    [assets, cameras, earthquakes, eonetEvents, flights, militaryFlights, ships, outages, gdeltEvents, threats, triggerFlyTo],
  );

  // Automatic SOC Alerts computation (cross-correlated real alerts!)
  const socAlerts = useMemo<SocAlert[]>(() => {
    const list: SocAlert[] = [];

    // 0. Noticias y Avisos de CIBERSEGURIDAD en Español (INCIBE-CERT, Segu-Info, Hispasec, ESET)
    gdeltEvents
      .filter((ev) => ev.category === 'Ciberseguridad')
      .slice(0, 12)
      .forEach((ev) => {
        const isCriticalWord = /(critica|crítica|cero|0-day|zero-day|rce|remota|ransomware|hackeo|omision|omisión|grave)/i.test(
          ev.title,
        );
        list.push({
          id: `cyber-news-${ev.id}`,
          severity: isCriticalWord ? 'high' : 'medium',
          category: 'cyber-news',
          title: ev.title,
          detail: `${ev.domain} · ${ev.locationName}`,
          lat: ev.lat,
          lon: ev.lon,
          url: ev.url,
          timestamp: new Date().toISOString(),
        });
      });

    // 0b. Vulnerabilidades Explotadas HOY (CISA KEV — en español)
    cisaKev.slice(0, 8).forEach((kev) => {
      const isRansom = kev.knownRansomware.toLowerCase() === 'known';
      list.push({
        id: `cisa-kev-${kev.cveID}`,
        severity: isRansom ? 'critical' : 'high',
        category: 'cisa-kev',
        title: `CISA KEV · ${kev.cveID} (${kev.vendorProject} ${kev.product})`,
        detail: `${kev.vulnerabilityName}: ${kev.shortDescription}${isRansom ? ' · Asociada a ransomware activo.' : ''}`,
        url: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(kev.cveID)}`,
        timestamp: kev.dateAdded || new Date().toISOString(),
      });
    });

    // 0c. Clima Espacial NOAA SWPC (tormenta solar / interferencia GPS-Radio)
    if (spaceWeather) {
      if (spaceWeather.kpIndex >= 4) {
        list.push({
          id: `sw-kp-${spaceWeather.kpIndex.toFixed(1)}`,
          severity: spaceWeather.kpIndex >= 6 ? 'critical' : 'high',
          category: 'space-weather',
          title: `Clima Espacial NOAA: ${spaceWeather.stormLevelEs} (Kp ${spaceWeather.kpIndex.toFixed(1)})`,
          detail: `Riesgo GPS/Radio: ${spaceWeather.gpsRiskEs} · Óvalo auroral en ±${spaceWeather.auroraLatDeg}°`,
          timestamp: spaceWeather.updatedAt,
        });
      }
      spaceWeather.alerts.slice(0, 3).forEach((al) => {
        list.push({
          id: `sw-al-${al.id}`,
          severity: spaceWeather.kpIndex >= 5 ? 'high' : 'medium',
          category: 'space-weather',
          title: `Aviso Solar NOAA (${spaceWeather.stormLevelEs})`,
          detail: al.messageEs,
          timestamp: al.time || spaceWeather.updatedAt,
        });
      });
    }

    // 0d. Semáforo de Caídas de Servicios Globales (Cloudflare / GitHub / Discord / OpenAI / Vercel / Supabase / Reddit)
    serviceStatus
      .filter((s) => s.indicator !== 'none' && s.indicator !== 'unknown')
      .forEach((s) => {
        list.push({
          id: `svc-${s.id}`,
          severity: s.indicator === 'critical' ? 'critical' : s.indicator === 'major' ? 'high' : 'medium',
          category: 'service-outage',
          title: `Incidente en ${s.name}: ${s.statusEs}`,
          detail: s.descriptionEs,
          url: s.url,
          timestamp: s.updatedAt,
        });
      });

    // 1. SSL expiring soon & critical CVEs / Diff / Reputación on monitored assets
    assets.forEach((a) => {
      if (a.reputation?.listed || (a.reputation?.kevCves && a.reputation.kevCves.length > 0)) {
        list.push({
          id: `rep-${a.id}`,
          severity: 'critical',
          category: 'cisa-kev',
          title: `Alerta Reputación / CISA KEV en ${a.target}`,
          detail: `${a.reputation.listed ? `Listada en ${a.reputation.sources.join(', ')}` : ''}${
            a.reputation.kevCves.length > 0 ? ` · CISA KEV: ${a.reputation.kevCves.join(', ')}` : ''
          }`,
          lat: a.lat,
          lon: a.lon,
          timestamp: a.last_scanned_at,
        });
      }
      if (a.ssl_expires_at) {
        const days = Math.ceil((new Date(a.ssl_expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
        if (days <= 20) {
          list.push({
            id: `ssl-${a.id}`,
            severity: days <= 7 ? 'critical' : 'high',
            category: 'ssl',
            title: `Certificado TLS por vencer (${days}d): ${a.target}`,
            detail: `Emisor: ${a.ssl_issuer || 'TLS'} · IP ${a.ip_address}`,
            lat: a.lat,
            lon: a.lon,
            timestamp: a.last_scanned_at,
          });
        }
      }
      if (a.last_diff && (a.last_diff.addedPorts.length > 0 || a.last_diff.addedCves.length > 0)) {
        list.push({
          id: `diff-${a.id}`,
          severity: a.last_diff.addedCves.length > 0 ? 'critical' : 'high',
          category: 'asset-diff',
          title: `Cambio detectado en superficie: ${a.target}`,
          detail: `+Puertos: ${a.last_diff.addedPorts.join(', ') || '0'} · +CVEs: ${a.last_diff.addedCves.join(', ') || '0'}`,
          lat: a.lat,
          lon: a.lon,
          timestamp: a.last_scanned_at,
        });
      }
      if (a.cves.length > 0) {
        list.push({
          id: `cve-${a.id}`,
          severity: a.risk_level,
          category: 'asset-diff',
          title: `${a.cves.length} CVE(s) expuestos en ${a.target}`,
          detail: `${a.cves.slice(0, 4).join(', ')} · IP ${a.ip_address}`,
          lat: a.lat,
          lon: a.lon,
          timestamp: a.last_scanned_at,
        });
      }
    });

    // 2. Terremotos importantes (M4.5+ globales o M2.5+ en Sudamérica) + cercanía a cables submarinos
    const strongEqs = earthquakes.filter((e) => e.magnitude >= 4.5).slice(0, 10);
    strongEqs.forEach((eq) => {
      let nearCableName: string | null = null;
      for (const cable of cables.slice(0, 45)) {
        for (const line of cable.lines) {
          for (let i = 0; i < line.length; i += 3) {
            const [cLon, cLat] = line[i];
            if (haversineKm(eq.lat, eq.lon, cLat, cLon) <= 220) {
              nearCableName = cable.name;
              break;
            }
          }
          if (nearCableName) break;
        }
        if (nearCableName) break;
      }
      if (nearCableName) {
        list.push({
          id: `eq-cable-${eq.id}`,
          severity: eq.magnitude >= 5.5 ? 'critical' : 'high',
          category: 'cable-seismic',
          title: `Terremoto M${eq.magnitude.toFixed(1)} cerca de cable submarino`,
          detail: `${eq.place} · a menos de 220 km del cable "${nearCableName}"`,
          lat: eq.lat,
          lon: eq.lon,
          url: eq.url,
          timestamp: new Date(eq.time).toISOString(),
        });
      } else {
        list.push({
          id: `eq-global-${eq.id}`,
          severity: eq.magnitude >= 5.5 ? 'critical' : 'high',
          category: 'earthquake',
          title: `Terremoto M${eq.magnitude.toFixed(1)} · ${eq.place}`,
          detail: `Profundidad ${eq.depthKm.toFixed(0)} km · Registro oficial USGS`,
          lat: eq.lat,
          lon: eq.lon,
          url: eq.url,
          timestamp: new Date(eq.time).toISOString(),
        });
      }
    });

    // 2b. Aviación: emergencias reales Squawk 7700/7600/7500 + aeronaves militares destacadas
    const allPlanes = [...flights, ...militaryFlights];
    allPlanes
      .filter((fl) => fl.squawk === '7700' || fl.squawk === '7600' || fl.squawk === '7500')
      .slice(0, 5)
      .forEach((fl) => {
        const motivo =
          fl.squawk === '7700'
            ? 'Emergencia general (7700)'
            : fl.squawk === '7600'
              ? 'Falla de radio (7600)'
              : 'Alerta de seguridad en vuelo (7500)';
        list.push({
          id: `sq-${fl.hex}`,
          severity: 'critical',
          category: 'military',
          title: `Alerta Aérea ${fl.callsign}: ${motivo}`,
          detail: `${fl.aircraft_type} a ${fl.alt_ft.toLocaleString()} ft · ${fl.speed_kt} kt`,
          lat: fl.lat,
          lon: fl.lon,
          timestamp: new Date().toISOString(),
        });
      });

    militaryFlights.slice(0, 5).forEach((fl) => {
      list.push({
        id: `mil-active-${fl.hex}`,
        severity: 'low',
        category: 'military',
        title: `Vuelo Militar/Gobierno activo: ${fl.callsign} (${fl.aircraft_type})`,
        detail: `Altitud ${fl.alt_ft.toLocaleString()} ft · Velocidad ${fl.speed_kt} kt · Rumbo ${Math.round(fl.heading)}°`,
        lat: fl.lat,
        lon: fl.lon,
        timestamp: new Date().toISOString(),
      });
    });

    // 2c. Clima y Desastres Naturales activos (NASA EONET en español)
    eonetEvents.slice(0, 6).forEach((ev) => {
      list.push({
        id: `eonet-alert-${ev.id}`,
        severity: ev.category.includes('Tormentas') || ev.category.includes('Volcanes') ? 'high' : 'medium',
        category: 'eonet',
        title: `${ev.category}: ${ev.title}`,
        detail: `Evento natural activo monitoreado por NASA EONET`,
        lat: ev.lat,
        lon: ev.lon,
        url: ev.link,
        timestamp: ev.date || new Date().toISOString(),
      });
    });

    // 3. Critical IODA Outages
    outages
      .filter((o) => o.level === 'critical')
      .slice(0, 8)
      .forEach((o) => {
        list.push({
          id: `outage-${o.id}`,
          severity: 'high',
          category: 'outage',
          title: `Corte / Anomalía Internet IODA: ${o.entityName}`,
          detail: o.summary,
          lat: o.lat,
          lon: o.lon,
          timestamp: new Date(o.time).toISOString(),
        });
      });

    // 4. Geofence perimeter alerts (earthquakes, threats, eonet, military inside user geofences)
    geofences.forEach((gf) => {
      earthquakes.forEach((eq) => {
        const d = haversineKm(gf.lat, gf.lon, eq.lat, eq.lon);
        if (d <= gf.radiusKm) {
          list.push({
            id: `gf-eq-${gf.id}-${eq.id}`,
            severity: eq.magnitude >= 4.5 ? 'critical' : 'medium',
            category: 'geofence',
            title: `Geocerca "${gf.name}": Sismo M${eq.magnitude.toFixed(1)}`,
            detail: `${eq.place} (${d.toFixed(0)} km del centro del perímetro)`,
            lat: eq.lat,
            lon: eq.lon,
            timestamp: new Date(eq.time).toISOString(),
          });
        }
      });
      eonetEvents.forEach((ev) => {
        const d = haversineKm(gf.lat, gf.lon, ev.lat, ev.lon);
        if (d <= gf.radiusKm) {
          list.push({
            id: `gf-eonet-${gf.id}-${ev.id}`,
            severity: 'high',
            category: 'geofence',
            title: `Geocerca "${gf.name}": ${ev.category}`,
            detail: `${ev.title} (${d.toFixed(0)} km)`,
            lat: ev.lat,
            lon: ev.lon,
            timestamp: ev.date || new Date().toISOString(),
          });
        }
      });
      militaryFlights.forEach((fl) => {
        const d = haversineKm(gf.lat, gf.lon, fl.lat, fl.lon);
        if (d <= gf.radiusKm) {
          list.push({
            id: `gf-mil-${gf.id}-${fl.hex}`,
            severity: 'medium',
            category: 'military',
            title: `Geocerca "${gf.name}": Aeronave MIL ${fl.callsign}`,
            detail: `${fl.aircraft_type} a ${fl.alt_ft.toLocaleString()} ft (${d.toFixed(0)} km)`,
            lat: fl.lat,
            lon: fl.lon,
            timestamp: new Date().toISOString(),
          });
        }
      });
    });

    // 5. Critical Cyber C2 threats
    threats
      .filter((t) => t.severity === 'critical')
      .slice(0, 4)
      .forEach((t) => {
        list.push({
          id: `thr-${t.id}`,
          severity: 'critical',
          category: 'threat',
          title: `Amenaza C2 activa: ${t.source_ip} (${t.source_country})`,
          detail: t.payload_summary,
          lat: t.source_lat,
          lon: t.source_lon,
          timestamp: t.created_at,
        });
      });

    return list.slice(0, 80);
  }, [assets, earthquakes, cables, outages, geofences, eonetEvents, flights, militaryFlights, threats, gdeltEvents, cisaKev, spaceWeather, serviceStatus]);

  // Auto-send critical geofence/SSL alerts to Telegram if enabled
  useEffect(() => {
    socAlerts
      .filter((a) => a.category === 'geofence' || a.category === 'ssl')
      .slice(0, 3)
      .forEach((a) => {
        notifyTelegramSafe(a.id, `⚠️ <b>Ojo F3nix · ${a.title}</b>\n${a.detail}`);
      });
  }, [socAlerts, notifyTelegramSafe]);

  // Seguimiento REAL en vivo para aeronaves: sondeo directo a adsb.lol cada 4s + interpolación suave cada 1s
  useEffect(() => {
    if (!trackTarget || trackTarget.kind !== 'flight') {
      setTrackedFlightLive(null);
      setTrackedFlightTrail([]);
      return;
    }

    const pool = trackTarget.isMilitary ? militaryFlights : flights;
    const initial = pool.find((f) => f.hex === trackTarget.id) || null;
    if (initial) {
      setTrackedFlightLive(initial);
      const initAltM = Math.max(1500, initial.alt_ft * 0.3048);
      setTrackedFlightTrail([{ lat: initial.lat, lon: initial.lon, altM: initAltM }]);
      setTrackLastSyncTs(Date.now());
    }

    let cancelled = false;
    const syncRealAdsb = async () => {
      const res = await fetchTrackedFlightByHex(trackTarget.id);
      if (cancelled || !res.flight) return;
      const fresh: FlightAircraft = {
        ...res.flight,
        isMilitary: trackTarget.isMilitary,
      };
      setTrackedFlightLive(fresh);
      setTrackLastSyncTs(Date.now());

      const altM = Math.max(1500, fresh.alt_ft * 0.3048);
      setTrackedFlightTrail((prev) => {
        const last = prev[prev.length - 1];
        if (last && Math.abs(last.lat - fresh.lat) < 0.0002 && Math.abs(last.lon - fresh.lon) < 0.0002) {
          return prev;
        }
        return [...prev, { lat: fresh.lat, lon: fresh.lon, altM }].slice(-120);
      });

      // Actualizar posición del ícono del avión en el globo y en el Inspector abierto
      const updater = (list: FlightAircraft[]) => {
        let found = false;
        const next = list.map((f) => {
          if (f.hex === fresh.hex) {
            found = true;
            return { ...f, ...fresh };
          }
          return f;
        });
        return found ? next : [fresh, ...next];
      };
      if (trackTarget.isMilitary) {
        setMilitaryFlights(updater);
      } else {
        setFlights(updater);
      }
      setSelected((prev) =>
        prev && prev.kind === 'flight' && prev.data.hex === fresh.hex ? { kind: 'flight', data: fresh } : prev,
      );
    };

    syncRealAdsb();
    const pollId = window.setInterval(syncRealAdsb, 4_000);

    // Movimiento fluido cada 1s por velocidad/rumbo real entre paquetes ADS-B (para que la cámara acompañe sin saltos)
    const stepId = window.setInterval(() => {
      setTrackedFlightLive((prev) => {
        if (!prev || prev.speed_kt < 15) return prev;
        const distKm = (prev.speed_kt * 1.852) / 3600;
        const radH = (prev.heading * Math.PI) / 180;
        const dLat = (distKm * Math.cos(radH)) / 111.32;
        const cosLat = Math.max(0.15, Math.cos((prev.lat * Math.PI) / 180));
        const dLon = (distKm * Math.sin(radH)) / (111.32 * cosLat);
        const moved: FlightAircraft = {
          ...prev,
          lat: prev.lat + dLat,
          lon: prev.lon + dLon,
        };
        const mover = (list: FlightAircraft[]) => list.map((f) => (f.hex === moved.hex ? { ...f, lat: moved.lat, lon: moved.lon } : f));
        if (trackTarget.isMilitary) setMilitaryFlights(mover);
        else setFlights(mover);
        return moved;
      });
    }, 1_000);

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      window.clearInterval(stepId);
    };
  }, [trackTarget]);

  // Camera Lock live coordinate resolution (centrado real con lookAt + estela 3D)
  const trackCoords = useMemo(() => {
    if (!trackTarget) return null;
    if (trackTarget.kind === 'satellite') {
      const sat = satellites.find((s) => s.id === trackTarget.id);
      if (!sat) return null;
      return {
        lat: sat.lat,
        lon: sat.lon,
        altM: sat.altKm * 1000,
        rangeM: 2_200_000,
        mode: 'top' as const,
        label: sat.name,
      };
    }
    const pool = trackTarget.isMilitary ? militaryFlights : flights;
    const fl = trackedFlightLive && trackedFlightLive.hex === trackTarget.id
      ? trackedFlightLive
      : pool.find((f) => f.hex === trackTarget.id);
    if (!fl) return null;
    const altM = Math.max(1500, fl.alt_ft * 0.3048);
    const trail = trackedFlightTrail.length > 0
      ? [...trackedFlightTrail, { lat: fl.lat, lon: fl.lon, altM }]
      : [{ lat: fl.lat, lon: fl.lon, altM }];
    return {
      lat: fl.lat,
      lon: fl.lon,
      altM,
      rangeM: trackCameraMode === 'chase' ? 16_000 : 28_000,
      headingDeg: fl.heading,
      mode: trackCameraMode,
      label: `${fl.callsign} · ${Math.round(fl.alt_ft).toLocaleString()} ft · ${fl.speed_kt} kt`,
      trailPoints: trail,
    };
  }, [trackTarget, satellites, flights, militaryFlights, trackedFlightLive, trackedFlightTrail, trackCameraMode]);

  // Total Ruler distance
  const rulerTotalKm = useMemo(() => {
    let sum = 0;
    for (let i = 1; i < rulerPoints.length; i++) {
      sum += haversineKm(rulerPoints[i - 1].lat, rulerPoints[i - 1].lon, rulerPoints[i].lat, rulerPoints[i].lon);
    }
    return sum;
  }, [rulerPoints]);

  // Handle globe pick point (Ruler or Geofence creation)
  const handleGlobePickPoint = useCallback(
    (lat: number, lon: number) => {
      if (interactionMode === 'ruler') {
        setRulerPoints((prev) => [...prev, { lat, lon }]);
        return;
      }
      if (interactionMode === 'geofence') {
        const gf: GeofenceZone = {
          id: `gf-${Date.now()}`,
          name: newFenceName.trim() || `Zona ${geofences.length + 1}`,
          lat,
          lon,
          radiusKm: newFenceRadius,
          createdAt: new Date().toISOString(),
        };
        setGeofences((prev) => [gf, ...prev]);
        setActiveLayers((prev) => ({ ...prev, geofences: true }));
        setInteractionMode('normal');
        showToast(`Geocerca "${gf.name}" (${gf.radiusKm} km) creada y monitoreando en vivo`, 'ok');
        return;
      }
      if (interactionMode === 'note') {
        const note: CustomNoteMarker = {
          id: `note-${Date.now()}`,
          title: newNoteTitle.trim() || `Marcador #${customNotes.length + 1}`,
          note: newNoteBody.trim(),
          lat,
          lon,
          createdAt: new Date().toISOString(),
        };
        setCustomNotes((prev) => [note, ...prev]);
        setActiveLayers((prev) => ({ ...prev, customNotes: true }));
        setSelected({ kind: 'note', data: note });
        setRightTab('inspector');
        setNewNoteTitle('');
        setNewNoteBody('');
        setInteractionMode('normal');
        showToast(`Nota táctica "${note.title}" fijada en el globo 3D`, 'ok');
      }
    },
    [interactionMode, newFenceName, newFenceRadius, geofences.length, newNoteTitle, newNoteBody, customNotes.length, showToast],
  );

  // Buscador Global de Lugares / Ciudades (Nominatim ES)
  const handlePlaceSearch = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (placeQuery.trim().length < 2) return;
      setIsSearchingPlaces(true);
      const res = await searchWorldPlaces(placeQuery.trim());
      setPlaceResults(res);
      setIsSearchingPlaces(false);
      if (res.length === 0) showToast('No se encontraron lugares con ese nombre.', 'info');
    },
    [placeQuery, showToast],
  );

  // Captura Táctica (PNG) estampada con fecha UTC, lat/lon/alt y modo visual
  const handleTacticalScreenshot = useCallback(() => {
    const dataUrl = captureGlobeRef.current?.();
    if (!dataUrl) {
      showToast('No se pudo capturar el globo en este momento.', 'err');
      return;
    }
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);

      // Sello táctico inferior
      const pad = 18;
      const barH = 44;
      ctx.fillStyle = 'rgba(4, 10, 24, 0.84)';
      ctx.fillRect(pad, canvas.height - barH - pad, Math.min(720, canvas.width - pad * 2), barH);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pad, canvas.height - barH - pad, Math.min(720, canvas.width - pad * 2), barH);

      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 14px monospace';
      const stamp = `OJO F3NIX  |  UTC ${new Date().toISOString().replace('T', ' ').slice(0, 19)}Z  |  LAT ${cursorCoords.lat.toFixed(3)}°  LON ${cursorCoords.lon.toFixed(3)}°  ALT ${Math.round(cursorCoords.altKm)} km`;
      ctx.fillText(stamp, pad + 14, canvas.height - pad - 17);

      const outUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = outUrl;
      a.download = `ojo-f3nix-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
      a.click();
      showToast('📸 Captura táctica PNG descargada con coordenadas UTC', 'ok');
    };
    img.src = dataUrl;
  }, [cursorCoords, showToast]);

  // Vuelos filtrados por Callsign / Tipo (civiles + militares)
  const matchedFlights = useMemo(() => {
    const q = flightSearchQuery.trim().toUpperCase();
    if (!q) return [];
    const pool = [
      ...flights.map((f) => ({ ...f, isMilitary: false })),
      ...militaryFlights.map((f) => ({ ...f, isMilitary: true })),
    ];
    return pool
      .filter(
        (f) =>
          f.callsign.toUpperCase().includes(q) ||
          f.hex.toUpperCase().includes(q) ||
          f.aircraft_type.toUpperCase().includes(q),
      )
      .slice(0, 8);
  }, [flightSearchQuery, flights, militaryFlights]);

  // Verificador de Phishing / Malware (URLhaus + OpenPhish + Blocklist)
  const handleCheckPhishing = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!phishingInput.trim()) return;
      setIsCheckingPhishing(true);
      try {
        const res = await checkPhishingUrl(phishingInput);
        setPhishingResult(res);
        showToast(
          res.verdict === 'malicious'
            ? `🚨 ${res.domain}: Phishing/Malware detectado`
            : res.verdict === 'suspicious'
              ? `⚠️ ${res.domain}: Patrón sospechoso`
              : `✓ ${res.domain}: Limpio en OpenPhish y URLhaus`,
          res.verdict === 'malicious' ? 'err' : res.verdict === 'suspicious' ? 'info' : 'ok',
        );
      } catch (err) {
        showToast((err as Error).message, 'err');
      } finally {
        setIsCheckingPhishing(false);
      }
    },
    [phishingInput, showToast],
  );

  // Recalcular próximos pasos de la ISS en el punto actual
  const handleCalcIssPassesHere = useCallback(
    (lat = cursorCoords.lat, lon = cursorCoords.lon, label = `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`) => {
      const issTle = parsedTlesRef.current.find((t) => t.name.toUpperCase().includes('ISS'));
      if (!issTle) {
        showToast('Esperá unos segundos a que carguen los satélites CelesTrak.', 'info');
        return;
      }
      const list = predictIssPasses(issTle, lat, lon, 48, 4);
      setIssPasses(list);
      setIssPassLabel(label);
      showToast(`Calculados ${list.length} próximos pasos de la ISS sobre ${label}`, 'ok');
    },
    [cursorCoords.lat, cursorCoords.lon, showToast],
  );

  // Botón Compartir Vista (link directo con coordenadas y filtro)
  const handleShareView = useCallback(async () => {
    const base =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === 'appassets.androidplatform.net'
        ? 'https://ojo-f3nix-kvpr.vercel.app'
        : window.location.origin;
    const params = new URLSearchParams({
      lat: cursorCoords.lat.toFixed(4),
      lon: cursorCoords.lon.toFixed(4),
      alt: String(Math.max(10, Math.round(cursorCoords.altKm))),
      shader: shaderMode,
    });
    const shareUrl = `${base}/?${params.toString()}`;
    if (shareFromAndroidOrWeb('Ojo F3nix — Vista 3D en vivo', `Mirá esta vista en vivo en Ojo F3nix:\n${shareUrl}`)) {
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('🔗 Link directo copiado al portapapeles (listo para WhatsApp/Telegram)', 'ok');
    } catch {
      window.prompt('Copiá este enlace directo para compartir tu vista:', shareUrl);
    }
  }, [cursorCoords.lat, cursorCoords.lon, cursorCoords.altKm, shaderMode, showToast]);

  // Modo TV / Segundo Monitor con Ticker en Español
  const handleToggleTvMode = useCallback(() => {
    setTvMode((prev) => {
      const next = !prev;
      if (next) {
        setPatrolActive(true);
        document.documentElement.requestFullscreen?.().catch(() => {});
        showToast('📺 Modo TV activado (presioná Esc o el botón superior para salir)', 'ok');
      } else {
        setPatrolActive(false);
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      }
      return next;
    });
  }, [showToast]);

  // Hora local exacta del lugar que estás mirando (calculada cada segundo)
  const localPlaceClock = useMemo(() => {
    const offsetSec =
      typeof viewportWeather?.utcOffsetSeconds === 'number'
        ? viewportWeather.utcOffsetSeconds
        : Math.round(cursorCoords.lon / 15) * 3600;
    const d = new Date(nowTs + offsetSec * 1000);
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    const sign = offsetSec >= 0 ? '+' : '-';
    const hrs = Math.round(Math.abs(offsetSec) / 3600);
    return {
      time: `${hh}:${mm}`,
      tzShort: `UTC${sign}${hrs}`,
      sunrise: viewportWeather?.sunrise ?? null,
      sunset: viewportWeather?.sunset ?? null,
    };
  }, [nowTs, viewportWeather, cursorCoords.lon]);

  // Layer presets for instant clean viewing (ZERO overlap!)
  const applyLayerPreset = (preset: 'base' | 'airsea' | 'cyber' | 'clear') => {
    const allOff: Record<LayerKey, boolean> = {
      shodan: false,
      subdomains: false,
      cameras: false,
      threats: false,
      outages: false,
      cables: false,
      landingPoints: false,
      satellites: false,
      launches: false,
      spaceWeather: false,
      flights: false,
      flightTrails: false,
      military: false,
      ships: false,
      earthquakes: false,
      eonet: false,
      gdelt: false,
      weatherRadar: false,
      dayNight: false,
      buildings3d: false,
      geofences: false,
      customNotes: false,
      torNodes: false,
      gpsJam: false,
      firmsFires: false,
      kiwiSdr: false,
    };
    if (preset === 'clear') {
      setActiveLayers(allOff);
      return;
    }
    if (preset === 'base') {
      setActiveLayers({
        ...allOff,
        shodan: true,
        cameras: true,
        cables: true,
        flights: true,
        earthquakes: true,
        geofences: true,
        customNotes: true,
      });
      return;
    }
    if (preset === 'airsea') {
      setActiveLayers({
        ...allOff,
        flights: true,
        flightTrails: true,
        military: true,
        satellites: true,
        launches: true,
        ships: true,
        weatherRadar: true,
        dayNight: true,
      });
      return;
    }
    setActiveLayers({
      ...allOff,
      shodan: true,
      subdomains: true,
      threats: true,
      outages: true,
      cables: true,
      landingPoints: true,
      gdelt: true,
    });
  };

  // Grouped layers for ultra-readable left drawer
  const layerGroups = useMemo(
    () => [
      {
        title: 'Ciber, Red & OSINT',
        items: [
          { key: 'shodan' as LayerKey, label: 'Shodan / Superficie', desc: 'Puertos, CVEs, Reputación', count: assets.length, color: 'text-emerald-400', icon: Shield },
          { key: 'subdomains' as LayerKey, label: 'Subdominios 3D', desc: 'Mapa de infraestructura', count: subdomains.length, color: 'text-indigo-400', icon: GitBranch },
          { key: 'threats' as LayerKey, label: 'Honeypot & C2', desc: 'abuse.ch + SANS DShield', count: threats.length, color: 'text-rose-400', icon: ShieldAlert },
          { key: 'outages' as LayerKey, label: 'Cortes Internet (IODA)', desc: 'Apagones BGP globales', count: outages.length, color: 'text-red-400', icon: WifiOff },
          { key: 'cables' as LayerKey, label: 'Cables Submarinos', desc: 'TeleGeography fibra', count: cables.length, color: 'text-sky-300', icon: Cable },
          { key: 'landingPoints' as LayerKey, label: 'Estaciones Cable & IXP', desc: 'Las Toninas, CABASE, DE-CIX', count: landingPoints.length, color: 'text-purple-300', icon: Server },
          { key: 'torNodes' as LayerKey, label: 'Nodos de Salida Tor', desc: 'Relays Onionoo en vivo', count: torNodes.length, color: 'text-purple-400', icon: ShieldAlert },
          { key: 'gdelt' as LayerKey, label: 'Noticias Ciber y Mundo', desc: 'INCIBE, Segu-Info, Hispasec, BBC', count: gdeltEvents.length, color: 'text-pink-400', icon: Newspaper },
        ],
      },
      {
        title: 'Aéreo, Espacial & Marítimo',
        items: [
          { key: 'flights' as LayerKey, label: 'Vuelos ADS-B Civiles', desc: settings.autoScanFlights ? 'Auto-scan al mover' : 'adsb.lol / OpenSky', count: flights.length, color: 'text-sky-400', icon: Plane },
          { key: 'flightTrails' as LayerKey, label: 'Rastros 3D de Vuelos', desc: 'Estelas de trayectoria viva', count: Object.keys(flightTrails).length, color: 'text-cyan-300', icon: Route },
          { key: 'military' as LayerKey, label: 'Vuelos Militares / Gob', desc: 'adsb.lol/v2/mil público', count: militaryFlights.length, color: 'text-amber-400', icon: Plane },
          { key: 'gpsJam' as LayerKey, label: 'Interferencia GPS (GPSJam)', desc: gpsJamDate ? `Hexágonos H3 (${gpsJamDate})` : 'Jamming / Spoofing GPS', count: gpsJamZones.length, color: 'text-rose-400', icon: Radio },
          { key: 'satellites' as LayerKey, label: 'Satélites (SGP4)', desc: 'CelesTrak en órbita', count: satellites.length, color: 'text-yellow-300', icon: Satellite },
          { key: 'launches' as LayerKey, label: 'Lanzamientos Cohetes', desc: 'SpaceX, NASA, ESA en vivo', count: launches.length, color: 'text-orange-400', icon: Rocket },
          { key: 'ships' as LayerKey, label: 'Barcos AIS en Vivo', desc: 'Digitraffic Marine AIS', count: ships.length, color: 'text-teal-400', icon: Anchor },
        ],
      },
      {
        title: 'Cámaras, Clima & Planeta',
        items: [
          { key: 'cameras' as LayerKey, label: 'Cámaras CCTV + Conos', desc: 'Caltrans, TfL, DGT, Asia, AR', count: cameras.length, color: 'text-cyan-400', icon: Video },
          { key: 'weatherRadar' as LayerKey, label: 'Clima, Aire & Radar', desc: '29 ciudades + AQI + IMERG', count: weatherStations.length, color: 'text-blue-300', icon: CloudRain },
          { key: 'spaceWeather' as LayerKey, label: 'Clima Espacial & Auroras', desc: spaceWeather ? `NOAA Kp ${spaceWeather.kpIndex.toFixed(1)} (${spaceWeather.stormLevelEs})` : 'NOAA SWPC Óvalo 3D', count: spaceWeather ? 2 : 0, color: 'text-emerald-300', icon: Sun },
          { key: 'dayNight' as LayerKey, label: 'Día/Noche Solar Real', desc: 'Sombra + Luces NASA', count: activeLayers.dayNight ? 1 : 0, color: 'text-indigo-300', icon: Moon },
          { key: 'earthquakes' as LayerKey, label: 'Sismos (USGS 24h)', desc: 'Magnitud M2.5+', count: earthquakes.length, color: 'text-orange-400', icon: Activity },
          { key: 'eonet' as LayerKey, label: 'Incendios & Tormentas', desc: 'NASA EONET abiertos', count: eonetEvents.length, color: 'text-amber-400', icon: Flame },
          { key: 'firmsFires' as LayerKey, label: 'Focos Incendio NASA 24h', desc: 'FIRMS MODIS alta confianza', count: firmsFires.length, color: 'text-rose-400', icon: Flame },
          { key: 'kiwiSdr' as LayerKey, label: 'Receptores Radio SDR', desc: 'KiwiSDR HF / Aviación en vivo', count: kiwiSdrStations.length, color: 'text-teal-300', icon: Radio },
        ],
      },
      {
        title: '3D, Perímetros & Notas',
        items: [
          { key: 'buildings3d' as LayerKey, label: 'Edificios 3D OSM', desc: settings.cesiumIonToken ? 'Ion Token activo' : 'Requiere Token gratis', count: activeLayers.buildings3d && settings.cesiumIonToken ? 1 : 0, color: 'text-amber-300', icon: Building2 },
          { key: 'geofences' as LayerKey, label: 'Geocercas Activas', desc: 'Alertas por perímetro', count: geofences.length, color: 'text-emerald-400', icon: Radar },
          { key: 'customNotes' as LayerKey, label: 'Mis Notas en el Globo', desc: 'Marcadores tácticos propios', count: customNotes.length, color: 'text-yellow-300', icon: StickyNote },
        ],
      },
    ],
    [
      assets.length,
      subdomains.length,
      threats.length,
      outages.length,
      cables.length,
      landingPoints.length,
      torNodes.length,
      gdeltEvents.length,
      flights.length,
      flightTrails,
      militaryFlights.length,
      gpsJamZones.length,
      gpsJamDate,
      satellites.length,
      launches.length,
      ships.length,
      cameras.length,
      weatherStations.length,
      spaceWeather,
      activeLayers.dayNight,
      activeLayers.buildings3d,
      earthquakes.length,
      eonetEvents.length,
      firmsFires.length,
      kiwiSdrStations.length,
      geofences.length,
      customNotes.length,
      settings.autoScanFlights,
      settings.cesiumIonToken,
    ],
  );

  const issSat = useMemo(() => satellites.find((s) => s.name.toUpperCase().includes('ISS')), [satellites]);
  const criticalAlertsCount = useMemo(
    () => socAlerts.filter((a) => a.severity === 'critical' || a.severity === 'high').length,
    [socAlerts],
  );

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#04070f] text-slate-100">
      {/* FULL-BLEED 3D CESIUM GLOBE */}
      <div className="absolute inset-0">
        <Globe3D
          shaderMode={shaderMode}
          baseMap={baseMap}
          activeLayers={activeLayers}
          weatherRadarTileUrl={weatherRadarTileUrl}
          globalPrecipTileUrl={globalPrecipTileUrl}
          weatherStations={weatherStations}
          cesiumIonToken={settings.cesiumIonToken}
          assets={assets}
          subdomains={subdomains}
          cameras={cameras}
          threats={threats}
          outages={outages}
          gdeltEvents={gdeltEvents}
          ships={ships}
          cables={cables}
          landingPoints={landingPoints}
          launches={launches}
          spaceWeather={spaceWeather}
          flightTrails={flightTrails}
          customNotes={customNotes}
          torNodes={torNodes}
          gpsJamZones={gpsJamZones}
          firmsFires={firmsFires}
          kiwiSdrStations={kiwiSdrStations}
          satellites={satellites}
          flights={flights}
          militaryFlights={militaryFlights}
          earthquakes={earthquakes}
          eonetEvents={eonetEvents}
          geofences={geofences}
          rulerPoints={rulerPoints}
          interactionMode={interactionMode}
          correlation={correlation}
          flyTo={flyTo}
          trackCoords={trackCoords}
          onSelectEntity={(ent) => {
            setSelected(ent);
            if (ent) setRightTab('inspector');
          }}
          onGlobePickPoint={handleGlobePickPoint}
          onCursorMove={setCursorCoords}
          onViewportMove={handleViewportMove}
          onRegisterCapture={(fn) => {
            captureGlobeRef.current = fn;
          }}
        />
      </div>

      {/* Hidden persistent audio player for Live World Radios */}
      <audio
        ref={audioRef}
        onPlay={() => setRadioPlaying(true)}
        onPause={() => setRadioPlaying(false)}
        onError={() => setRadioPlaying(false)}
        className="hidden"
      />

      {/* INTERACTION MODE BANNER (only when Ruler, Geofence or Note pick mode is active) */}
      {interactionMode !== 'normal' && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-2 rounded-xl border border-cyan-400/60 bg-[#04101f]/95 backdrop-blur-md text-xs shadow-2xl">
          <span className="font-semibold text-cyan-200">
            {interactionMode === 'ruler'
              ? `Regla 3D activa: hacé clic en puntos del globo · Total: ${rulerTotalKm.toFixed(1)} km (${(rulerTotalKm * 0.539957).toFixed(1)} NM)`
              : interactionMode === 'geofence'
                ? `Modo Geocerca: hacé clic en el globo para ubicar "${newFenceName}" (${newFenceRadius} km)`
                : `Modo Nota Táctica: hacé clic en el globo para fijar "${newNoteTitle.trim() || 'Nueva Nota'}"`}
          </span>
          {interactionMode === 'ruler' && rulerPoints.length > 0 && (
            <button
              onClick={() => setRulerPoints([])}
              className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              Limpiar
            </button>
          )}
          <button
            onClick={() => setInteractionMode('normal')}
            className="px-2 py-0.5 rounded bg-cyan-500 text-slate-950 font-bold cursor-pointer"
          >
            Salir
          </button>
        </div>
      )}

      {/* MODO TV / SEGUNDO MONITOR OVERLAY */}
      {tvMode && (
        <>
          <div className="pointer-events-none fixed top-3 left-3 right-3 z-40 flex items-center justify-between gap-2">
            <div className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-2xl border border-cyan-500/40 bg-[#050b18]/88 backdrop-blur-md shadow-2xl">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399] animate-pulse" />
              <span className="text-xs font-bold tracking-widest text-white">OJO F3NIX · SALA DE OPERACIONES EN VIVO</span>
              <span className="font-mono text-[11px] text-cyan-300">UTC {clockUtc}Z</span>
              <span className="font-mono text-[11px] text-amber-200">
                LOCAL {localPlaceClock.time} ({localPlaceClock.tzShort})
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleTvMode}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-rose-100 text-xs font-bold backdrop-blur-md cursor-pointer"
            >
              <X className="w-4 h-4" />
              Salir Modo TV (Esc)
            </button>
          </div>

          {/* Ticker deslizante continuo de alertas en español */}
          <div className="fixed bottom-0 left-0 right-0 z-40 h-10 bg-[#040914]/92 border-t border-cyan-500/35 backdrop-blur-md flex items-center overflow-hidden">
            <div className="shrink-0 h-full px-3 bg-cyan-500/20 border-r border-cyan-400/40 flex items-center gap-1.5 font-mono text-[11px] font-bold text-cyan-200">
              <Bell className="w-3.5 h-3.5 text-amber-300" />
              EN VIVO
            </div>
            <div className="flex-1 overflow-hidden">
              <div className="animate-tv-ticker text-xs text-slate-200 gap-8 px-4">
                {[...socAlerts.slice(0, 14), ...socAlerts.slice(0, 14)].map((al, idx) => (
                  <span key={`${al.id}-${idx}`} className="inline-flex items-center gap-2">
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold uppercase ${
                        al.severity === 'critical'
                          ? 'bg-rose-500/30 text-rose-200'
                          : al.severity === 'high'
                            ? 'bg-orange-500/30 text-orange-200'
                            : 'bg-cyan-500/20 text-cyan-200'
                      }`}
                    >
                      {al.category === 'cisa-kev'
                        ? 'CISA KEV'
                        : al.category === 'service-outage'
                          ? 'SERVICIO'
                          : al.category === 'space-weather'
                            ? 'SOLAR'
                            : al.category === 'earthquake' || al.category === 'cable-seismic'
                              ? 'SISMO'
                              : 'ALERTA'}
                    </span>
                    <span className="font-medium">{al.title}</span>
                    <span className="text-slate-600">•</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* TOP TACTICAL COMMAND BAR */}
      {!tvMode && (
      <header className="pointer-events-none absolute top-2 md:top-3 left-2 md:left-3 right-2 md:right-3 z-30 flex flex-nowrap items-center justify-between gap-1.5 md:gap-2">
        {/* Brand + Shodan Quick Audit */}
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-cyan-500/30 bg-[#060c19]/88 backdrop-blur-md px-2 md:px-2.5 py-1.5 shadow-xl min-w-0">
          <div className="flex items-center gap-1.5 pr-1.5 md:pr-2 border-r border-slate-800 shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399] animate-pulse" />
            <div>
              <div className="text-[10.5px] md:text-[11px] font-bold tracking-wider text-white leading-none whitespace-nowrap">OJO F3NIX</div>
              <div className="text-[8.5px] font-mono text-cyan-400/90 mt-0.5 hidden xl:block whitespace-nowrap">CIBER-OSINT 3D · $0</div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAuditTarget(scanInput);
            }}
            className="flex items-center gap-1 min-w-0"
          >
            <div className="relative hidden sm:block">
              <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="IP o dominio..."
                className="w-28 lg:w-36 xl:w-48 bg-slate-950/90 border border-slate-700/80 focus:border-cyan-400 rounded-lg pl-6 pr-2 py-1 text-[11px] font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isScanning || !scanInput.trim()}
              className="hidden sm:inline-flex px-2 py-1 rounded-lg text-[11px] font-semibold bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {isScanning ? '...' : 'Auditar'}
            </button>
            <button
              type="button"
              onClick={() => handleAuditTarget('mi-ip')}
              disabled={isScanning}
              className="px-1.5 py-1 rounded-lg text-[10.5px] font-mono font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              title="Auditar tu propia IP pública WAN"
            >
              Mi IP
            </button>
          </form>
        </div>

        {/* Right Controls */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-slate-700/70 bg-[#060c19]/88 backdrop-blur-md px-1.5 md:px-2 py-1.5 shadow-xl shrink-0">
          <div className="hidden md:flex items-center gap-0.5 pr-1.5 border-r border-slate-800">
            <Eye className="w-3.5 h-3.5 text-slate-400 mr-0.5 hidden xl:block" />
            {(
              [
                ['standard', 'Norm'],
                ['nvg', 'Noct'],
                ['flir', 'Térm'],
                ['crt', 'Rad'],
              ] as Array<[ShaderMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                onClick={() => setShaderMode(mode)}
                className={`px-1.5 py-1 rounded-md text-[10.5px] font-mono font-semibold border transition cursor-pointer ${
                  shaderMode === mode
                    ? mode === 'nvg'
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : mode === 'flir'
                        ? 'bg-orange-500/25 border-orange-400 text-orange-200'
                        : 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                    : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="hidden lg:flex items-center gap-0.5 pr-1.5 border-r border-slate-800">
            <Map className="w-3.5 h-3.5 text-slate-400 hidden xl:block" />
            {(
              [
                ['satellite', 'Sat'],
                ['dark', 'Osc'],
                ['topo', 'Mapa'],
              ] as Array<[BaseMapMode, string]>
            ).map(([bm, label]) => (
              <button
                key={bm}
                onClick={() => setBaseMap(bm)}
                className={`px-1.5 py-1 rounded-md text-[10.5px] border cursor-pointer ${
                  baseMap === bm
                    ? 'bg-slate-800 border-slate-600 text-white font-semibold'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              preloadAndroidInterstitial();
              setOpsWallOpen(true);
            }}
            className="hidden sm:inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[10.5px] font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 cursor-pointer whitespace-nowrap"
            title="Muro de Cámaras (Ops Wall)"
          >
            <Video className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Muro</span> Cám.
          </button>

          <button
            onClick={() => {
              setEdgeAiUrl(undefined);
              setEdgeAiOpen(true);
            }}
            className="hidden md:inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[10.5px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 cursor-pointer whitespace-nowrap"
            title="IA Edge sobre Video (TensorFlow.js)"
          >
            <Cpu className="w-3.5 h-3.5" />
            IA
          </button>

          <button
            onClick={() => setAlertsOpen(true)}
            className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[10.5px] font-semibold border cursor-pointer whitespace-nowrap ${
              criticalAlertsCount > 0
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
            }`}
            title="Centro de Alertas en vivo"
          >
            <Bell className="w-3.5 h-3.5" />
            {socAlerts.length}
          </button>

          {!androidNative && updateInfo?.updateAvailable && (
            <button
              onClick={() => setUpdateModalOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-[0_0_12px_rgba(16,185,129,0.5)] cursor-pointer whitespace-nowrap"
              title={`Nueva versión v${updateInfo.latestVersion} disponible en GitHub`}
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              v{updateInfo.latestVersion}
            </button>
          )}

          <button
            onClick={() => setIntegrationsOpen(true)}
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[10.5px] font-semibold bg-slate-900 border border-slate-700 text-slate-300 hover:border-cyan-400/50 hover:text-white cursor-pointer whitespace-nowrap"
            title="Configurar Telegram, Windy, Edificios 3D y Supabase"
          >
            <Settings className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden xl:inline">Ajustes</span>
          </button>
        </div>
      </header>
      )}

      {/* TOAST */}
      {toast && (
        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-50">
          <div
            className={`px-4 py-2 rounded-xl border backdrop-blur-md text-xs font-medium shadow-2xl ${
              toast.tone === 'err'
                ? 'bg-rose-950/90 border-rose-500/50 text-rose-200'
                : toast.tone === 'ok'
                  ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
                  : 'bg-slate-950/90 border-cyan-500/45 text-cyan-200'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* LEFT COLLAPSIBLE OPERATIONS DRAWER */}
      {!tvMode && (
      <div className="pointer-events-none absolute top-[58px] md:top-[64px] left-2 right-2 md:right-auto md:left-3 bottom-[68px] md:bottom-16 z-25 md:z-20 flex items-start gap-1.5">
        {drawerOpen && (
          <aside className="pointer-events-auto w-full md:w-[312px] max-h-full flex flex-col rounded-2xl border border-slate-700/75 bg-[#060c19]/95 md:bg-[#060c19]/90 backdrop-blur-md shadow-2xl overflow-hidden text-xs">
            {/* 4 Clean Tabs + mobile close */}
            <div className="flex items-center border-b border-slate-800 bg-slate-950/75">
            <div className="flex-1 grid grid-cols-4">
              {(
                [
                  ['layers', 'Capas', Layers],
                  ['assets', 'Shodan', Shield],
                  ['cameras', 'Cáms', Video],
                  ['tools', 'Útiles', Wrench],
                ] as const
              ).map(([tabKey, label, Icon]) => (
                <button
                  key={tabKey}
                  onClick={() => setDrawerTab(tabKey)}
                  className={`flex items-center justify-center gap-1 py-2.5 text-[11px] font-semibold border-b-2 transition cursor-pointer ${
                    drawerTab === tabKey
                      ? 'border-cyan-400 text-cyan-300 bg-cyan-500/10'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="md:hidden px-2.5 py-2 text-slate-400 hover:text-white cursor-pointer"
              title="Cerrar panel"
            >
              <X className="w-4 h-4" />
            </button>
            </div>

            <div className="p-3 overflow-y-auto space-y-3">
              {/* TAB 1: CAPAS (GROUPED + PRESETS FOR ZERO CLUTTER) */}
              {drawerTab === 'layers' && (
                <>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        ['base', 'Base'],
                        ['airsea', 'Aéreo/Mar'],
                        ['cyber', 'Ciber'],
                        ['clear', 'Limpiar'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        onClick={() => applyLayerPreset(k)}
                        className="py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[10px] font-semibold text-slate-300 hover:text-cyan-200 cursor-pointer"
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  {layerGroups.map((group) => (
                    <div key={group.title} className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                        {group.title}
                      </div>
                      {group.items.map((layer) => {
                        const Icon = layer.icon;
                        const enabled = activeLayers[layer.key];
                        return (
                          <label
                            key={layer.key}
                            className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl border transition cursor-pointer ${
                              enabled
                                ? 'bg-slate-900/90 border-slate-700/90'
                                : 'bg-slate-950/45 border-slate-800/50 opacity-60 hover:opacity-90'
                            }`}
                          >
                            <div className="flex items-start gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={enabled}
                                onChange={() => {
                                  if (layer.key === 'buildings3d' && !enabled && !settings.cesiumIonToken.trim()) {
                                    setIntegrationsOpen(true);
                                    showToast('Pegá tu token gratuito de Cesium Ion en Config para activar Edificios 3D.', 'info');
                                    return;
                                  }
                                  setActiveLayers((prev) => ({ ...prev, [layer.key]: !prev[layer.key] }));
                                }}
                                className="mt-0.5 accent-cyan-400 cursor-pointer"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 font-semibold text-slate-100 text-[11px]">
                                  <Icon className={`w-3.5 h-3.5 shrink-0 ${layer.color}`} />
                                  <span className="truncate">{layer.label}</span>
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">{layer.desc}</div>
                              </div>
                            </div>
                            <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-[10px] text-slate-300 shrink-0">
                              {layer.count}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  ))}

                  <button
                    onClick={() => refreshAllFeeds(cursorCoords.lat, cursorCoords.lon)}
                    disabled={isRefreshingFeeds}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isRefreshingFeeds ? 'animate-spin' : ''}`} />
                    Refrescar Feeds en Vivo
                  </button>
                </>
              )}

              {/* TAB 2: SHODAN + PHISHING CHECK + NMAP XML */}
              {drawerTab === 'assets' && (
                <>
                  <button
                    type="button"
                    onClick={() => setSecurityCheckOpen(true)}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 font-bold text-[11px] cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                    Centro &quot;¿Estoy Seguro?&quot; (Claves + Phishing)
                  </button>

                  {/* Verificador de Phishing / Malware en Vivo (URLhaus + OpenPhish + Blocklist) */}
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold text-rose-300">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Verificador Phishing / Malware
                    </div>
                    <form onSubmit={handleCheckPhishing} className="flex gap-1.5">
                      <input
                        value={phishingInput}
                        onChange={(e) => setPhishingInput(e.target.value)}
                        placeholder="Pegá URL o dominio sospechoso..."
                        className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 font-mono text-[11px] text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={isCheckingPhishing || !phishingInput.trim()}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isCheckingPhishing ? '...' : 'Chequear'}
                      </button>
                    </form>
                    {phishingResult && (
                      <div
                        className={`p-2 rounded-lg border text-[10.5px] space-y-1 ${
                          phishingResult.verdict === 'malicious'
                            ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                            : phishingResult.verdict === 'suspicious'
                              ? 'bg-amber-950/50 border-amber-500/50 text-amber-200'
                              : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                        }`}
                      >
                        <div className="font-bold">{phishingResult.verdictEs}</div>
                        <div className="font-mono text-[9.5px] text-slate-300">
                          {phishingResult.domain}
                          {phishingResult.ip ? ` (${phishingResult.ip})` : ''}
                          {phishingResult.isTorExit ? ' · 🧅 Nodo Tor' : ''}
                        </div>
                        {phishingResult.sources.length > 0 && (
                          <div className="text-[9.5px] opacity-90">{phishingResult.sources.join(' · ')}</div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                      Auditoría Rápida (Shodan + RDAP + DNS + TLS)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['mi-ip', '192.168.1.1', '1.1.1.1', 'github.com', 'cloudflare.com'].map((sample) => (
                        <button
                          key={sample}
                          onClick={() => handleAuditTarget(sample)}
                          disabled={isScanning}
                          className="px-2 py-0.5 rounded-md bg-slate-950 hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-400/50 font-mono text-[10px] text-cyan-300 cursor-pointer"
                        >
                          + {sample}
                        </button>
                      ))}
                    </div>
                    <label className="mt-1 w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 font-semibold text-[11px] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Importar Reporte Nmap (.xml)
                      <input
                        type="file"
                        accept=".xml,text/xml,application/xml"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleImportNmapXml(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  {assets.map((asset) => (
                    <button
                      key={asset.id}
                      onClick={() => {
                        setSelected({ kind: 'asset', data: asset });
                        setRightTab('inspector');
                        triggerFlyTo(asset.lat, asset.lon, 220_000);
                      }}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-900/75 hover:bg-slate-800/90 border border-slate-800 transition cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-100 truncate">{asset.target}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono text-[9px] uppercase font-bold ${
                            asset.risk_level === 'critical'
                              ? 'bg-rose-500/25 text-rose-300'
                              : asset.risk_level === 'high'
                                ? 'bg-orange-500/25 text-orange-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {asset.risk_level}
                        </span>
                      </div>
                      <div className="font-mono text-[10px] text-slate-400 flex justify-between">
                        <span>{asset.ip_address}</span>
                        <span>
                          {asset.open_ports.length}p · {asset.cves.length} CVE
                          {asset.history && asset.history.length > 1 ? ` · ${asset.history.length}h` : ''}
                        </span>
                      </div>
                    </button>
                  ))}
                </>
              )}

              {/* TAB 3: CÁMARAS + FILTROS AMIGABLES + ZAPPING + WINDY */}
              {drawerTab === 'cameras' && (
                <>
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => setOpsWallOpen(true)}
                        className="py-1.5 px-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/40 text-purple-200 font-semibold text-[10.5px] cursor-pointer"
                      >
                        + Ops Wall / Mi CCTV
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCamZapping((v) => {
                            const next = !v;
                            showToast(
                              next ? '🌍 Zapping Mundial activado (salta cada 18s)' : 'Zapping de cámaras detenido',
                              next ? 'ok' : 'info',
                            );
                            return next;
                          });
                        }}
                        className={`py-1.5 px-2 rounded-xl border font-semibold text-[10.5px] cursor-pointer ${
                          camZapping
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                            : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/40 text-emerald-200'
                        }`}
                      >
                        {camZapping ? '⏹ Parar Zapping' : '🌍 Viajar (Zapping)'}
                      </button>
                    </div>

                    {/* Buscador instantáneo por ciudad, país o calle */}
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={camSearch}
                        onChange={(e) => setCamSearch(e.target.value)}
                        placeholder="Buscar cámara por ciudad o país (Madrid, Londres...)"
                        className="w-full bg-slate-950/90 border border-slate-700/90 focus:border-cyan-400 rounded-xl pl-8 pr-7 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none"
                      />
                      {camSearch && (
                        <button
                          type="button"
                          onClick={() => setCamSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                          title="Limpiar búsqueda"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Accesos rápidos a ciudades y países con cámaras en vivo */}
                    {!camSearch && (
                      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                        {['Argentina', 'Brasil', 'Chile', 'México', 'Madrid', 'Londres', 'Suiza', 'Islandia', 'Miami', 'Las Vegas', 'Vancouver', 'Japón', 'Australia', 'Hong Kong'].map(
                          (cityChip) => (
                            <button
                              key={cityChip}
                              type="button"
                              onClick={() => {
                                setCamFilter('all');
                                setCamSearch(cityChip);
                              }}
                              className="px-1.5 py-0.5 rounded bg-slate-900/90 hover:bg-cyan-500/20 border border-slate-800 hover:border-cyan-400/45 text-[9.5px] text-slate-300 hover:text-cyan-200 whitespace-nowrap cursor-pointer"
                            >
                              {cityChip}
                            </button>
                          ),
                        )}
                      </div>
                    )}

                    {/* Filtros regionales y por formato */}
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['all', `Todas (${cameras.length})`],
                          ['ar', '🌎 LatAm'],
                          ['na', '🇺🇸 EE.UU./CA'],
                          ['eu', '🇪🇺 Europa'],
                          ['asia', '🌏 Asia/Oc.'],
                          ['video', '🎬 Video Vivo'],
                          ['space', '🛰️ Espacio'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setCamFilter(k)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                            camFilter === k
                              ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 px-0.5">
                      <span>
                        Mostrando <strong className="text-cyan-300">{filteredCameras.length}</strong> cámaras reales
                      </span>
                      {(camSearch || camFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setCamSearch('');
                            setCamFilter('all');
                          }}
                          className="text-cyan-300 hover:underline cursor-pointer"
                        >
                          Ver todas
                        </button>
                      )}
                    </div>

                    <button
                      onClick={handleLoadWindyHere}
                      className="w-full py-1.5 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 font-semibold text-[11px] cursor-pointer"
                    >
                      🌍 Cargar +Cámaras Aquí (Red Windy Global)
                    </button>
                  </div>

                  {filteredCameras.length === 0 && (
                    <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-center text-[11px] text-slate-400">
                      No hay cámaras que coincidan con &quot;{camSearch}&quot;. Probá otra ciudad o tocá{' '}
                      <strong className="text-cyan-300">Cargar Webcams Windy</strong>.
                    </div>
                  )}

                  {filteredCameras.map((cam) => (
                    <button
                      key={cam.id}
                      onClick={() => {
                        setActiveLayers((p) => ({ ...p, cameras: true }));
                        setSelected({ kind: 'camera', data: cam });
                        setRightTab('inspector');
                        if (window.innerWidth < 768) setDrawerOpen(false);
                        triggerFlyTo(cam.lat, cam.lon, 8500, -55);
                      }}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-900/75 hover:bg-slate-800/90 border border-slate-800 transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-100 truncate">{cam.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono text-[9px] uppercase ${
                            cam.category === 'own_cctv'
                              ? 'bg-purple-500/25 text-purple-200'
                              : cam.stream_type === 'hls' || cam.stream_type === 'mp4'
                                ? 'bg-emerald-500/20 text-emerald-200'
                                : 'bg-cyan-500/20 text-cyan-200'
                          }`}
                        >
                          {cam.category === 'own_cctv' ? 'PROPIA' : cam.stream_type}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {cam.city}, {cam.country} · Cono {cam.heading_deg}° ({cam.fov_deg}° FOV)
                      </div>
                    </button>
                  ))}
                </>
              )}

              {/* TAB 4: HERRAMIENTAS TÁCTICAS (BUSCADOR, RADIO, PATRULLA, VUELOS, NOTAS, CAPTURA, REGLA, GEOCERCAS, SUBDOMINIOS) */}
              {drawerTab === 'tools' && (
                <div className="space-y-3">
                  {/* Buscador Global de Ciudades / Lugares (OSM Nominatim en Español) */}
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="inline-flex items-center gap-1.5 font-bold text-cyan-300">
                      <MapPin className="w-3.5 h-3.5" />
                      Ir a cualquier Ciudad / Lugar
                    </div>
                    <form onSubmit={handlePlaceSearch} className="flex gap-1.5">
                      <input
                        value={placeQuery}
                        onChange={(e) => setPlaceQuery(e.target.value)}
                        placeholder="Ej: Bariloche, Córdoba, Tokio..."
                        className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={isSearchingPlaces || placeQuery.trim().length < 2}
                        className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isSearchingPlaces ? '...' : 'Ir'}
                      </button>
                    </form>
                    {placeResults.length > 0 && (
                      <div className="space-y-1 max-h-32 overflow-y-auto pt-1 border-t border-slate-800">
                        {placeResults.map((pl, idx) => (
                          <div
                            key={`${pl.lat}-${pl.lon}-${idx}`}
                            className="flex items-center gap-1 rounded bg-slate-950/90 border border-slate-800 hover:border-cyan-400/40 pr-1"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                triggerFlyTo(pl.lat, pl.lon, 65_000, -70);
                                lastFlightCenterRef.current = { lat: pl.lat, lon: pl.lon, ts: Date.now() };
                                fetchFlights(pl.lat, pl.lon, 220)
                                  .then((r) => {
                                    if (r.flights.length > 0) setFlights(r.flights);
                                  })
                                  .catch(() => {});
                                fetchPointWeather(pl.lat, pl.lon)
                                  .then((st) => {
                                    if (st) setViewportWeather(st);
                                  })
                                  .catch(() => {});
                                handleCalcIssPassesHere(pl.lat, pl.lon, pl.city || pl.name.split(',')[0]);
                                showToast(`Volando a ${pl.city || pl.name.split(',')[0]}`, 'ok');
                              }}
                              className="flex-1 min-w-0 text-left px-2 py-1 hover:bg-cyan-500/15 cursor-pointer"
                            >
                              <div className="font-semibold text-slate-100 truncate">{pl.city || pl.name.split(',')[0]}</div>
                              <div className="text-[9px] text-slate-400 truncate">{pl.name}</div>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenCityWeather({
                                  city: pl.city || pl.name.split(',')[0].trim(),
                                  country: pl.country || pl.name.split(',').slice(-1)[0]?.trim() || 'Mundo',
                                  lat: pl.lat,
                                  lon: pl.lon,
                                })
                              }
                              className="px-1.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 font-bold text-[9.5px] shrink-0 cursor-pointer"
                              title="Ver pronóstico actual + 7 días"
                            >
                              ☀️ 7d
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Acciones Rápidas: Radio, Patrulla, Captura, Compartir, Modo TV */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRadioOpen(true)}
                      className={`flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-xl border text-[10px] font-semibold cursor-pointer ${
                        radioPlaying
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          : 'bg-slate-900/80 border-slate-800 hover:border-cyan-400/40 text-slate-200'
                      }`}
                    >
                      <Radio className="w-4 h-4 text-cyan-400" />
                      {radioPlaying ? 'Radio ON' : 'Radios'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPatrolActive((v) => {
                          const next = !v;
                          showToast(
                            next
                              ? '🛰️ Modo Patrulla Automática activado (rota cada 20s)'
                              : 'Modo Patrulla detenido',
                            next ? 'ok' : 'info',
                          );
                          return next;
                        });
                      }}
                      className={`flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-xl border text-[10px] font-semibold cursor-pointer ${
                        patrolActive
                          ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                          : 'bg-slate-900/80 border-slate-800 hover:border-amber-400/40 text-slate-200'
                      }`}
                    >
                      {patrolActive ? (
                        <Square className="w-4 h-4 text-amber-300" />
                      ) : (
                        <Play className="w-4 h-4 text-amber-300" />
                      )}
                      {patrolActive ? 'Parar Tour' : 'Patrulla'}
                    </button>
                    <button
                      type="button"
                      onClick={handleTacticalScreenshot}
                      className="flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-emerald-400/45 text-slate-200 text-[10px] font-semibold cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-emerald-400" />
                      Captura PNG
                    </button>
                    <button
                      type="button"
                      onClick={handleShareView}
                      className="col-span-2 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-[10.5px] font-semibold cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Compartir Vista (Link)
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleTvMode}
                      className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/45 text-indigo-200 text-[10.5px] font-semibold cursor-pointer"
                      title="Ocultar paneles y mostrar ticker continuo para TV o segundo monitor"
                    >
                      <Tv className="w-3.5 h-3.5" />
                      Modo TV
                    </button>
                  </div>

                  {/* Monitor Dólar AR & Cripto en Vivo (DolarApi + CoinGecko — 0 ruido en el mapa) */}
                  {markets && (markets.dollars.length > 0 || markets.cryptos.length > 0) && (
                    <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                          <DollarSign className="w-3.5 h-3.5" />
                          Dólar AR &amp; Cripto en Vivo
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            fetchMarketsSnapshot().then((m) => {
                              if (m) setMarkets(m);
                              showToast('Cotizaciones actualizadas', 'ok');
                            });
                          }}
                          className="text-[10px] text-slate-400 hover:text-emerald-300 cursor-pointer"
                        >
                          Refrescar
                        </button>
                      </div>
                      {markets.dollars.length > 0 && (
                        <div className="grid grid-cols-2 gap-1 font-mono text-[10px]">
                          {markets.dollars.slice(0, 6).map((d) => (
                            <div
                              key={d.casa}
                              className="flex items-center justify-between px-2 py-1 rounded-lg bg-slate-950/90 border border-slate-800"
                            >
                              <span className="text-slate-400">{d.nombre}</span>
                              <strong className="text-emerald-300">${Math.round(d.venta).toLocaleString('es-AR')}</strong>
                            </div>
                          ))}
                        </div>
                      )}
                      {markets.cryptos.length > 0 && (
                        <div className="grid grid-cols-2 gap-1 font-mono text-[10px] pt-1 border-t border-slate-800">
                          {markets.cryptos.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-center justify-between px-2 py-1 rounded-lg bg-slate-950/90 border border-slate-800"
                            >
                              <span className="text-amber-300 font-bold">{c.symbol}</span>
                              <span className="text-slate-100">
                                ${c.usd >= 100 ? Math.round(c.usd).toLocaleString('en-US') : c.usd.toFixed(2)}
                                <span className={`ml-1 text-[9px] ${c.change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                  {c.change24h >= 0 ? '+' : ''}
                                  {c.change24h.toFixed(1)}%
                                </span>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Radar Rápido "¿Tembló recién?" (Especial Sudamérica/LatAm + Mundo) */}
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1.5 font-bold text-orange-300">
                        <Activity className="w-3.5 h-3.5" />
                        ¿Tembló recién?
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setQuakeRegion('latam')}
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold border cursor-pointer ${
                            quakeRegion === 'latam'
                              ? 'bg-orange-500/20 border-orange-400/50 text-orange-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          LatAm
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuakeRegion('world')}
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold border cursor-pointer ${
                            quakeRegion === 'world'
                              ? 'bg-orange-500/20 border-orange-400/50 text-orange-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          Mundo
                        </button>
                      </div>
                    </div>
                    {recentQuakesList.length === 0 ? (
                      <div className="text-[10px] text-slate-400">Sin sismos M2.5+ recientes en esta región.</div>
                    ) : (
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {recentQuakesList.map((eq) => {
                          const minsAgo = Math.max(1, Math.round((nowTs - eq.time) / 60_000));
                          const agoText =
                            minsAgo < 60
                              ? `Hace ${minsAgo} min`
                              : `Hace ${Math.round(minsAgo / 60)} h`;
                          return (
                            <button
                              key={eq.id}
                              type="button"
                              onClick={() => {
                                setActiveLayers((p) => ({ ...p, earthquakes: true }));
                                setSelected({ kind: 'earthquake', data: eq });
                                setRightTab('inspector');
                                triggerFlyTo(eq.lat, eq.lon, 280_000);
                              }}
                              className="w-full text-left px-2 py-1 rounded-lg bg-slate-950/90 hover:bg-orange-500/15 border border-slate-800 hover:border-orange-400/40 cursor-pointer"
                            >
                              <div className="flex items-center justify-between font-mono text-[10px]">
                                <strong className={eq.magnitude >= 5 ? 'text-rose-300' : 'text-orange-300'}>
                                  M{eq.magnitude.toFixed(1)}
                                </strong>
                                <span className="text-slate-400">{agoText}</span>
                              </div>
                              <div className="text-[10px] text-slate-200 truncate">{eq.place}</div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Semáforo de Caídas Globales (Cloudflare, GitHub, Discord, OpenAI, Vercel, Supabase, Reddit) */}
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-bold text-cyan-300">
                        <Wifi className="w-3.5 h-3.5" />
                        Semáforo de Caídas
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          fetchServiceStatus().then((list) => {
                            if (list.length > 0) setServiceStatus(list);
                            showToast('Estado de servicios actualizado', 'ok');
                          });
                        }}
                        className="text-[10px] text-slate-400 hover:text-cyan-300 cursor-pointer"
                        title="Actualizar estado"
                      >
                        Refrescar
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {serviceStatus.map((svc) => (
                        <a
                          key={svc.id}
                          href={svc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-slate-950/90 border border-slate-800 hover:border-slate-600 text-[10px]"
                          title={`${svc.name}: ${svc.descriptionEs}`}
                        >
                          <span className="truncate text-slate-200">{svc.name}</span>
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              svc.indicator === 'none'
                                ? 'bg-emerald-400'
                                : svc.indicator === 'minor'
                                  ? 'bg-amber-400 animate-pulse'
                                  : svc.indicator === 'major' || svc.indicator === 'critical'
                                    ? 'bg-rose-500 animate-pulse'
                                    : 'bg-slate-500'
                            }`}
                          />
                        </a>
                      ))}
                    </div>
                  </div>

                  {/* Próximos Pasos de la ISS sobre tu Ciudad (cálculo local satellite.js) */}
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1.5 font-bold text-amber-300 truncate">
                        <Satellite className="w-3.5 h-3.5 shrink-0" />
                        Pasos ISS · {issPassLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCalcIssPassesHere()}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-200 hover:bg-amber-500/25 cursor-pointer shrink-0"
                      >
                        Aquí
                      </button>
                    </div>
                    {issPasses.length === 0 ? (
                      <div className="text-[10px] text-slate-400">
                        Tocá &quot;Aquí&quot; para calcular cuándo pasa la Estación Espacial Internacional sobre este punto.
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {issPasses.slice(0, 3).map((p, i) => (
                          <div
                            key={`${p.startTime}-${i}`}
                            className="px-2 py-1 rounded-lg bg-slate-950/90 border border-slate-800 text-[10px]"
                          >
                            <div className="flex items-center justify-between font-mono text-amber-200">
                              <span>
                                {new Date(p.startTime).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })}{' '}
                                {new Date(p.startTime).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              <span>
                                Máx {p.maxElevationDeg}° · {p.durationMin} min
                              </span>
                            </div>
                            <div className="text-[9.5px] text-slate-400">
                              {p.directionEs} · {p.visibilityEs}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Clima Espacial NOAA SWPC (resumen en vivo) */}
                  {spaceWeather && (
                    <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                          <Sun className="w-3.5 h-3.5" />
                          Clima Espacial (NOAA)
                        </span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-emerald-200">
                          Kp {spaceWeather.kpIndex.toFixed(1)} · {spaceWeather.stormLevelEs}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Riesgo GPS/Radio: <span className="text-slate-200">{spaceWeather.gpsRiskEs}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveLayers((p) => ({ ...p, spaceWeather: !p.spaceWeather }))}
                        className={`w-full py-1 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                          activeLayers.spaceWeather
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        {activeLayers.spaceWeather ? 'Ocultar Óvalo Auroral 3D' : 'Mostrar Óvalo Auroral 3D'}
                      </button>
                    </div>
                  )}

                  {/* Buscador de Vuelos en Vivo (Callsign / Tipo) */}
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="inline-flex items-center gap-1.5 font-bold text-sky-300">
                      <Plane className="w-3.5 h-3.5" />
                      Buscar Vuelo por Callsign
                    </div>
                    <input
                      value={flightSearchQuery}
                      onChange={(e) => setFlightSearchQuery(e.target.value)}
                      placeholder="Ej: ARG, LAN, B738, RCH..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 font-mono text-slate-100"
                    />
                    {matchedFlights.length > 0 && (
                      <div className="space-y-1 max-h-32 overflow-y-auto pt-1 border-t border-slate-800">
                        {matchedFlights.map((fl) => (
                          <button
                            key={`${fl.isMilitary ? 'm' : 'c'}-${fl.hex}`}
                            type="button"
                            onClick={() => {
                              setActiveLayers((p) => ({
                                ...p,
                                flights: fl.isMilitary ? p.flights : true,
                                military: fl.isMilitary ? true : p.military,
                              }));
                              setSelected({ kind: 'flight', data: fl });
                              setRightTab('inspector');
                              triggerFlyTo(fl.lat, fl.lon, 65_000, -70);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/90 hover:bg-sky-500/15 border border-slate-800 font-mono text-[10px] cursor-pointer"
                          >
                            <span className={fl.isMilitary ? 'text-amber-300 font-bold' : 'text-sky-200 font-bold'}>
                              {fl.isMilitary ? 'MIL · ' : ''}
                              {fl.callsign}
                            </span>
                            <span className="text-slate-400">
                              {fl.aircraft_type} · {fl.alt_ft.toLocaleString()} ft
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Notas y Marcadores Propios */}
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="inline-flex items-center gap-1.5 font-bold text-yellow-300">
                      <StickyNote className="w-3.5 h-3.5" />
                      Notas y Marcadores Propios
                    </div>
                    <input
                      value={newNoteTitle}
                      onChange={(e) => setNewNoteTitle(e.target.value)}
                      placeholder="Título del marcador..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-slate-100"
                    />
                    <input
                      value={newNoteBody}
                      onChange={(e) => setNewNoteBody(e.target.value)}
                      placeholder="Nota u observación (opcional)..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setInteractionMode((m) => (m === 'note' ? 'normal' : 'note'))}
                      className={`w-full py-1.5 rounded-lg font-semibold border cursor-pointer ${
                        interactionMode === 'note'
                          ? 'bg-yellow-400 text-slate-950 border-yellow-300'
                          : 'bg-yellow-500/15 text-yellow-200 border-yellow-400/40'
                      }`}
                    >
                      {interactionMode === 'note' ? 'Hacé clic en el Globo...' : '+ Fijar Nota en el Globo'}
                    </button>
                    {customNotes.length > 0 && (
                      <div className="space-y-1 pt-1 border-t border-slate-800 max-h-28 overflow-y-auto">
                        {customNotes.map((n) => (
                          <div
                            key={n.id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/80 border border-slate-800"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelected({ kind: 'note', data: n });
                                setRightTab('inspector');
                                triggerFlyTo(n.lat, n.lon, 90_000);
                              }}
                              className="text-left min-w-0 flex-1 cursor-pointer"
                            >
                              <div className="font-semibold text-yellow-200 truncate">{n.title}</div>
                            </button>
                            <button
                              type="button"
                              onClick={() => setCustomNotes((prev) => prev.filter((x) => x.id !== n.id))}
                              className="p-1 text-rose-400 hover:text-rose-200 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Regla de Medición 3D */}
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-bold text-cyan-300">
                        <Ruler className="w-3.5 h-3.5" />
                        Regla de Medición 3D
                      </span>
                      {rulerPoints.length > 0 && (
                        <span className="font-mono text-[10px] text-cyan-200">{rulerTotalKm.toFixed(1)} km</span>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => setInteractionMode((m) => (m === 'ruler' ? 'normal' : 'ruler'))}
                        className={`flex-1 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                          interactionMode === 'ruler'
                            ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                            : 'bg-cyan-500/15 text-cyan-200 border-cyan-400/40'
                        }`}
                      >
                        {interactionMode === 'ruler' ? 'Detener Regla' : 'Medir en el Globo'}
                      </button>
                      {rulerPoints.length > 0 && (
                        <button
                          onClick={() => setRulerPoints([])}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                        >
                          Limpiar
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Geocercas (Geofencing) */}
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                      <Radar className="w-3.5 h-3.5" />
                      Geocercas (Alertas por Zona)
                    </div>
                    <input
                      value={newFenceName}
                      onChange={(e) => setNewFenceName(e.target.value)}
                      placeholder="Nombre del perímetro..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-slate-100"
                    />
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                      <span>Radio: {newFenceRadius} km</span>
                      <input
                        type="range"
                        min={50}
                        max={600}
                        step={25}
                        value={newFenceRadius}
                        onChange={(e) => setNewFenceRadius(Number(e.target.value))}
                        className="w-36 accent-emerald-400"
                      />
                    </div>
                    <button
                      onClick={() => setInteractionMode((m) => (m === 'geofence' ? 'normal' : 'geofence'))}
                      className={`w-full py-1.5 rounded-lg font-semibold border cursor-pointer ${
                        interactionMode === 'geofence'
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-emerald-500/15 text-emerald-200 border-emerald-400/40'
                      }`}
                    >
                      {interactionMode === 'geofence' ? 'Hacé clic en el Globo...' : '+ Marcar Geocerca en el Globo'}
                    </button>

                    {geofences.length > 0 && (
                      <div className="space-y-1 pt-1 border-t border-slate-800">
                        {geofences.map((gf) => (
                          <div
                            key={gf.id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/80 border border-slate-800"
                          >
                            <button
                              onClick={() => triggerFlyTo(gf.lat, gf.lon, Math.max(250_000, gf.radiusKm * 4500))}
                              className="text-left min-w-0 flex-1 cursor-pointer"
                            >
                              <div className="font-semibold text-emerald-200 truncate">{gf.name}</div>
                              <div className="font-mono text-[9px] text-slate-400">{gf.radiusKm} km</div>
                            </button>
                            <button
                              onClick={() => setGeofences((prev) => prev.filter((x) => x.id !== gf.id))}
                              className="p-1 text-rose-400 hover:text-rose-200 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Mapa 3D de Subdominios */}
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="inline-flex items-center gap-1.5 font-bold text-indigo-300">
                      <GitBranch className="w-3.5 h-3.5" />
                      Mapa 3D de Subdominios
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleMapSubdomains(subdomainInput);
                      }}
                      className="flex gap-1.5"
                    >
                      <input
                        value={subdomainInput}
                        onChange={(e) => setSubdomainInput(e.target.value)}
                        placeholder="Ej: cloudflare.com"
                        className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 font-mono text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={isScanning || !subdomainInput.trim()}
                        className="px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/45 text-indigo-200 font-semibold cursor-pointer"
                      >
                        Mapear
                      </button>
                    </form>
                    {subdomains.length > 0 && (
                      <div className="flex items-center justify-between text-[10px] text-indigo-200">
                        <span>{subdomains.length} subdominios activos en 3D</span>
                        <button
                          onClick={() => setSubdomains([])}
                          className="text-slate-400 hover:text-white underline cursor-pointer"
                        >
                          Limpiar
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Acceso rápido a Seguridad Personal + Guía Bienvenida + App Windows (.exe) */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSecurityCheckOpen(true)}
                      className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[10.5px] font-semibold cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      ¿Estoy Seguro?
                    </button>
                    <button
                      type="button"
                      onClick={() => setWelcomeOpen(true)}
                      className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[10.5px] font-semibold cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
                      Guía Rápida
                    </button>
                  </div>

                  {/* Acceso rápido a App de Escritorio Windows (.exe) cuando se usa desde navegador web */}
                  {!window.ojoF3nixDesktop?.isDesktop && (
                    <a
                      href="https://github.com/f3nixhack/ojo-f3nix/releases/latest"
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-950/35 hover:bg-emerald-950/55 border border-emerald-500/35 text-emerald-200 transition"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[11px]">Descargar App Windows (.exe)</div>
                        <div className="text-[9.5px] text-emerald-300/80">
                          Gratis · Incluye escaneo LAN y actualizaciones 1-clic
                        </div>
                      </div>
                      <ArrowUpCircle className="w-4 h-4 shrink-0 rotate-180 text-emerald-400" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </aside>
        )}

        <button
          onClick={() => setDrawerOpen((v) => !v)}
          className="hidden md:inline-flex pointer-events-auto mt-2 p-1.5 rounded-xl border border-slate-700/80 bg-[#060c19]/90 text-slate-300 hover:text-white hover:border-cyan-400/60 shadow-lg cursor-pointer"
          title={drawerOpen ? 'Ocultar panel izquierdo' : 'Mostrar panel izquierdo'}
        >
          {drawerOpen ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>
      </div>
      )}

      {/* RIGHT FLOATING DOCK: TABBED INSPECTOR + CORRELATION */}
      {!tvMode && (selected || correlation) && (
        <div className="pointer-events-none absolute top-auto md:top-[64px] left-2 right-2 md:left-auto md:right-3 bottom-[68px] md:bottom-24 z-25 md:z-20 flex flex-col items-stretch md:items-end gap-2 max-h-[64vh] md:max-h-none">
          {selected && correlation && (
            <div className="pointer-events-auto w-[340px] max-w-[calc(100vw-24px)] grid grid-cols-2 gap-1 p-1 rounded-xl border border-slate-700/80 bg-[#060c19]/92 backdrop-blur-md text-[11px] font-semibold shadow-lg">
              <button
                onClick={() => setRightTab('inspector')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  rightTab === 'inspector'
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                Inspector
              </button>
              <button
                onClick={() => setRightTab('correlation')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  rightTab === 'correlation'
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                Correlación ({correlation.matches.length})
              </button>
            </div>
          )}

          {selected && (!correlation || rightTab === 'inspector') && (
            <div className="pointer-events-auto">
              <InspectorPanel
                selected={selected}
                pinnedCameraIds={pinnedCameraIds}
                isScanning={isScanning}
                pauseEmbeds={
                  opsWallOpen ||
                  edgeAiOpen ||
                  supabaseModalOpen ||
                  integrationsOpen ||
                  alertsOpen ||
                  radioOpen ||
                  updateModalOpen ||
                  welcomeOpen ||
                  securityCheckOpen ||
                  myCityOpen
                }
                trackTarget={trackTarget}
                onClose={() => setSelected(null)}
                onFlyTo={(lat, lon, height) => triggerFlyTo(lat, lon, height)}
                onCorrelate={(name, lat, lon, r) => runCorrelation(name, lat, lon, r)}
                onRescanAsset={(asset) => handleAuditTarget(asset.target)}
                onMapSubdomains={(domain) => handleMapSubdomains(domain)}
                onDeleteAsset={(id) => {
                  setAssets((prev) => prev.filter((a) => a.id !== id));
                  setSelected(null);
                }}
                onDeleteNote={(id) => {
                  setCustomNotes((prev) => prev.filter((n) => n.id !== id));
                }}
                onAuditIp={(ip) => handleAuditTarget(ip)}
                onTogglePinCamera={(id) =>
                  setPinnedCameraIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
                }
                onOpenEdgeAi={(cam) => {
                  setEdgeAiUrl(cam && cam.stream_type !== 'youtube' ? cam.stream_url : undefined);
                  setEdgeAiOpen(true);
                }}
                onToggleTrack={(t) => {
                  setTrackTarget(t);
                  if (t) showToast(`Camera Lock activado: siguiendo a ${t.label} en vivo`, 'ok');
                }}
                onOpenWeather7d={(city, country, lat, lon) =>
                  handleOpenCityWeather({ city, country, lat, lon })
                }
              />
            </div>
          )}

          {correlation && (!selected || rightTab === 'correlation') && (
            <div className="pointer-events-auto">
              <CorrelationCard
                correlation={correlation}
                onChangeRadius={(r) => {
                  if (correlation) runCorrelation(correlation.originName, correlation.lat, correlation.lon, r);
                }}
                onClear={() => {
                  setCorrelation(null);
                  setRightTab('inspector');
                }}
                onFlyTo={(lat, lon, h) => triggerFlyTo(lat, lon, h)}
              />
            </div>
          )}
        </div>
      )}

      {/* BOTTOM TACTICAL DOCK (DESKTOP) */}
      {!tvMode && (
      <footer className="hidden md:flex pointer-events-none absolute bottom-3 left-3 right-3 z-20 flex-wrap items-end justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-1.5 rounded-xl border border-slate-700/75 bg-[#060c19]/88 backdrop-blur-md font-mono text-[11px] text-slate-300 shadow-lg">
          <span className="text-cyan-300 font-semibold">UTC {clockUtc}Z</span>
          <span className="text-slate-600">|</span>
          <span className="inline-flex items-center gap-1 text-amber-200" title="Hora local exacta del lugar que estás mirando">
            <Clock className="w-3 h-3 text-amber-300" />
            <strong>{localPlaceClock.time}</strong>
            <span className="text-[9.5px] text-slate-400 hidden xl:inline">{localPlaceClock.tzShort}</span>
          </span>
          <span className="text-slate-600">|</span>
          <span>
            LAT <strong className="text-white">{cursorCoords.lat.toFixed(2)}°</strong>
          </span>
          <span>
            LON <strong className="text-white">{cursorCoords.lon.toFixed(2)}°</strong>
          </span>
          <span className="hidden md:inline">
            ALT <strong className="text-emerald-300">{Math.round(cursorCoords.altKm).toLocaleString()} km</strong>
          </span>
        </div>

        {/* Live Viewport Weather Pill (shown anywhere in the world when Clima Mundial is ON) */}
        {activeLayers.weatherRadar && viewportWeather && (
          <button
            onClick={() => {
              setSelected({ kind: 'weather', data: viewportWeather });
              setRightTab('inspector');
            }}
            className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-xl border border-sky-400/45 bg-[#041426]/92 text-sky-200 font-mono text-[11px] shadow-lg hover:border-sky-300 cursor-pointer"
            title="Clima en vivo del lugar que estás mirando (clic para ver detalle)"
          >
            <span>{viewportWeather.emoji}</span>
            <strong className="text-white">{viewportWeather.tempC.toFixed(1)}°C</strong>
            <span className="font-sans text-sky-200">{viewportWeather.conditionEs}</span>
            <span className="text-slate-500">|</span>
            <span>Hum {viewportWeather.humidity}%</span>
            <span className="hidden md:inline">
              · Viento {viewportWeather.windKmh} km/h {viewportWeather.windDir}
            </span>
            {typeof viewportWeather.aqi === 'number' && (
              <span className="hidden lg:inline text-emerald-300">
                · Aire {viewportWeather.aqiLabelEs || `AQI ${viewportWeather.aqi}`}
              </span>
            )}
            {viewportWeather.marine && viewportWeather.marine.waveHeightM !== null && (
              <span className="hidden xl:inline text-cyan-300">
                · 🌊 {viewportWeather.marine.waveHeightM}m
              </span>
            )}
          </button>
        )}

        {/* Active Radio Mini-Pill */}
        {activeRadio && (
          <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-xl border border-cyan-400/50 bg-[#051829]/92 text-cyan-100 text-[11px] shadow-lg">
            <Radio className={`w-3.5 h-3.5 text-cyan-300 ${radioPlaying ? 'animate-pulse' : ''}`} />
            <button
              type="button"
              onClick={() => setRadioOpen(true)}
              className="max-w-[140px] truncate font-semibold hover:underline cursor-pointer"
              title="Abrir panel de radios"
            >
              {activeRadio.name}
            </button>
            <button
              type="button"
              onClick={handleStopRadio}
              className="p-0.5 rounded hover:bg-rose-500/30 text-rose-300 cursor-pointer"
              title="Detener radio"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Patrol Mode Mini-Pill */}
        {patrolActive && (
          <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-xl border border-amber-400/55 bg-amber-950/90 text-amber-200 font-mono text-[11px] shadow-lg">
            <Play className="w-3.5 h-3.5 animate-pulse" />
            <span>PATRULLA AUTO</span>
            <button
              type="button"
              onClick={() => setPatrolActive(false)}
              className="p-0.5 rounded hover:bg-amber-800/70 cursor-pointer"
              title="Detener patrulla"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Camera Lock indicator pill */}
        {trackTarget && (
          <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-xl border border-emerald-400/60 bg-emerald-950/92 text-emerald-200 font-mono text-[11px] shadow-lg">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
            <LocateFixed className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span>
              EN VIVO: <strong>{trackTarget.label}</strong>
              {trackedFlightLive && trackTarget.kind === 'flight'
                ? ` · ${Math.round(trackedFlightLive.alt_ft).toLocaleString()} ft · ${trackedFlightLive.speed_kt} kt`
                : ''}
            </span>
            {trackTarget.kind === 'flight' && (
              <button
                type="button"
                onClick={() => setTrackCameraMode((m) => (m === 'top' ? 'chase' : 'top'))}
                className="px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-[10px] text-emerald-100 cursor-pointer"
                title="Alternar cámara Cenital / Persecución 3D detrás del avión"
              >
                {trackCameraMode === 'top' ? '🎯 Cenital' : '✈️ 3D Atrás'}
              </button>
            )}
            {trackLastSyncTs > 0 && trackTarget.kind === 'flight' && (
              <span className="text-[9.5px] text-emerald-300/80 hidden xl:inline">
                ADS-B {Math.max(0, Math.round((nowTs - trackLastSyncTs) / 1000))}s
              </span>
            )}
            <button
              onClick={() => setTrackTarget(null)}
              className="p-0.5 rounded hover:bg-emerald-800/70 cursor-pointer"
              title="Soltar seguimiento"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Zapping Mini-Pill */}
        {camZapping && (
          <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-xl border border-cyan-400/55 bg-cyan-950/90 text-cyan-200 font-mono text-[11px] shadow-lg">
            <Video className="w-3.5 h-3.5 animate-pulse" />
            <span>ZAPPING CÁMS</span>
            <button
              type="button"
              onClick={() => setCamZapping(false)}
              className="p-0.5 rounded hover:bg-cyan-800/70 cursor-pointer"
              title="Detener zapping"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Fly-To Presets */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-700/75 bg-[#060c19]/88 backdrop-blur-md shadow-lg">
          <button
            type="button"
            onClick={handleOpenMyCity}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-emerald-200 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 cursor-pointer"
            title="Clima actual, pronóstico 7 días, buscador de ciudades, ISS, sismos y vuelos"
          >
            <MapPin className="w-3 h-3 text-emerald-300" />
            Mi Ciudad · Clima 7d
          </button>
          <Globe className="w-3.5 h-3.5 text-cyan-400 mr-0.5 hidden sm:block" />
          {FLY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => {
                triggerFlyTo(preset.lat, preset.lon, preset.height);
                if (preset.id === 'bsas' || preset.id === 'california') {
                  lastFlightCenterRef.current = { lat: preset.lat, lon: preset.lon, ts: Date.now() };
                  fetchFlights(preset.lat, preset.lon, 220)
                    .then((res) => {
                      if (res.flights.length > 0) setFlights(res.flights);
                    })
                    .catch(() => {});
                }
              }}
              className="px-2 py-1 rounded-md text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-800/90 border border-transparent hover:border-slate-700 cursor-pointer"
              title={preset.label}
            >
              {preset.shortLabel}
            </button>
          ))}
          {issSat && (
            <button
              onClick={() => {
                setSelected({ kind: 'satellite', data: issSat });
                setRightTab('inspector');
                setTrackTarget({ kind: 'satellite', id: issSat.id, label: issSat.name });
              }}
              className="px-2 py-1 rounded-md text-[11px] font-mono font-semibold text-amber-300 hover:bg-amber-500/20 border border-amber-400/35 cursor-pointer"
              title="Seguir Estación Espacial Internacional en 3D"
            >
              Seguir ISS
            </button>
          )}
        </div>
      </footer>
      )}

      {/* MOBILE CAMERA LOCK PILL (< 768px) */}
      {!tvMode && trackTarget && (
        <div className="md:hidden fixed bottom-[66px] left-2 right-2 z-30 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border border-emerald-400/60 bg-emerald-950/95 text-emerald-100 font-mono text-[10.5px] shadow-xl">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
            <span className="truncate">
              <strong>{trackTarget.label}</strong>
              {trackedFlightLive && trackTarget.kind === 'flight'
                ? ` · ${Math.round(trackedFlightLive.alt_ft).toLocaleString()} ft · ${trackedFlightLive.speed_kt} kt`
                : ''}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {trackTarget.kind === 'flight' && (
              <button
                type="button"
                onClick={() => setTrackCameraMode((m) => (m === 'top' ? 'chase' : 'top'))}
                className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/45 text-[10px] cursor-pointer"
              >
                {trackCameraMode === 'top' ? '🎯 Cenital' : '✈️ 3D'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setTrackTarget(null)}
              className="p-0.5 rounded bg-emerald-900/80 text-emerald-200 cursor-pointer"
              title="Soltar seguimiento"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* NATIVE-STYLE MOBILE BOTTOM NAV BAR (< 768px) */}
      {!tvMode && (
        <nav className="md:hidden fixed bottom-1.5 left-2 right-2 z-30 grid grid-cols-5 gap-1 p-1 rounded-2xl border border-slate-700/80 bg-[#060c19]/95 backdrop-blur-md shadow-2xl">
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              if (drawerOpen && drawerTab === 'layers') {
                setDrawerOpen(false);
              } else {
                setDrawerTab('layers');
                setDrawerOpen(true);
              }
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold cursor-pointer ${
              drawerOpen && drawerTab === 'layers'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                : 'text-slate-300'
            }`}
          >
            <Layers className="w-4 h-4" />
            Capas
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              preloadAndroidInterstitial();
              handleOpenMyCity();
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold cursor-pointer ${
              myCityOpen
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                : 'text-emerald-300'
            }`}
          >
            <MapPin className="w-4 h-4" />
            Mi Ciudad
          </button>
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              if (drawerOpen && drawerTab === 'cameras') {
                setDrawerOpen(false);
              } else {
                setDrawerTab('cameras');
                setDrawerOpen(true);
              }
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold cursor-pointer ${
              drawerOpen && drawerTab === 'cameras'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                : 'text-slate-300'
            }`}
          >
            <Video className="w-4 h-4" />
            Cámaras
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              preloadAndroidInterstitial();
              setSecurityCheckOpen(true);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold cursor-pointer ${
              securityCheckOpen
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                : 'text-amber-300'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Seguridad
          </button>
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              if (drawerOpen && drawerTab === 'tools') {
                setDrawerOpen(false);
              } else {
                setDrawerTab('tools');
                setDrawerOpen(true);
              }
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold cursor-pointer ${
              drawerOpen && drawerTab === 'tools'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                : 'text-slate-300'
            }`}
          >
            <Wrench className="w-4 h-4" />
            Útiles
          </button>
        </nav>
      )}

      {/* MODALS */}
      <OpsWallModal
        isOpen={opsWallOpen}
        onClose={() => {
          setOpsWallOpen(false);
          maybeShowAndroidInterstitial('ops_wall_close');
        }}
        cameras={cameras}
        pinnedIds={pinnedCameraIds}
        onTogglePin={(id) =>
          setPinnedCameraIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
        }
        onAddCamera={(cam) => {
          setCameras((prev) => [cam, ...prev]);
          setPinnedCameraIds((prev) => [cam.id, ...prev]);
          if (user && isSupabaseConfigured) saveCameraToSupabase(cam, user.id).catch(() => {});
          showToast(`Cámara "${cam.name}" agregada con cono 3D en el globo`, 'ok');
        }}
        onDeleteCamera={(id) => {
          setCameras((prev) => prev.filter((c) => c.id !== id));
          setPinnedCameraIds((prev) => prev.filter((x) => x !== id));
        }}
        onFlyToCamera={(cam) => {
          setSelected({ kind: 'camera', data: cam });
          setRightTab('inspector');
          triggerFlyTo(cam.lat, cam.lon, 6500, -52);
        }}
      />

      <EdgeAiOverlay
        isOpen={edgeAiOpen}
        onClose={() => setEdgeAiOpen(false)}
        initialStreamUrl={edgeAiUrl}
      />

      <AlertsModal
        isOpen={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        alerts={socAlerts}
        soundEnabled={settings.soundEnabled}
        telegramReady={Boolean(settings.telegramBotToken && settings.telegramChatId)}
        onToggleSound={() => setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }))}
        onFlyTo={(lat, lon, h) => triggerFlyTo(lat, lon, h)}
        onSendToTelegram={async (alert) => {
          try {
            await sendTelegramAlert(
              settings.telegramBotToken,
              settings.telegramChatId,
              `🛰️ <b>Ojo F3nix · ${alert.title}</b>\n${alert.detail}`,
            );
            showToast('Alerta enviada a tu Telegram', 'ok');
          } catch (e) {
            showToast((e as Error).message, 'err');
          }
        }}
      />

      <IntegrationsModal
        isOpen={integrationsOpen}
        onClose={() => setIntegrationsOpen(false)}
        settings={settings}
        updateInfo={updateInfo}
        isCheckingUpdate={isCheckingUpdate}
        onCheckUpdate={() => handleCheckUpdate(true)}
        onOpenUpdateModal={() => setUpdateModalOpen(true)}
        onSave={(next) => {
          setSettings(next);
          showToast('Configuración guardada localmente', 'ok');
        }}
        onOpenSupabase={() => setSupabaseModalOpen(true)}
      />

      <UpdateModal
        isOpen={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
        updateInfo={updateInfo}
        isChecking={isCheckingUpdate}
        onCheckNow={() => handleCheckUpdate(true)}
      />

      <SupabaseModal
        isOpen={supabaseModalOpen}
        onClose={() => setSupabaseModalOpen(false)}
        user={user}
        onSyncNow={syncFromSupabase}
      />

      <RadioModal
        isOpen={radioOpen}
        onClose={() => setRadioOpen(false)}
        activeStation={activeRadio}
        isPlaying={radioPlaying}
        volume={radioVolume}
        onSelectStation={handlePlayRadio}
        onStop={handleStopRadio}
        onVolumeChange={setRadioVolume}
      />

      <WelcomeModal
        isOpen={welcomeOpen}
        onClose={dismissWelcome}
        onPickMyCity={(dontShow) => {
          dismissWelcome(dontShow);
          handleOpenMyCity();
        }}
        onPickCameras={(dontShow) => {
          dismissWelcome(dontShow);
          setDrawerOpen(true);
          setDrawerTab('cameras');
          setActiveLayers((p) => ({ ...p, cameras: true }));
          const firstCam = cameras.find((c) => c.stream_type === 'mp4' || c.stream_type === 'hls') || cameras[0];
          if (firstCam) {
            setSelected({ kind: 'camera', data: firstCam });
            setRightTab('inspector');
            triggerFlyTo(firstCam.lat, firstCam.lon, 8500, -55);
          }
        }}
        onPickSecurity={(dontShow) => {
          dismissWelcome(dontShow);
          setSecurityCheckOpen(true);
        }}
      />

      <SecurityCheckModal
        isOpen={securityCheckOpen}
        onClose={() => {
          setSecurityCheckOpen(false);
          maybeShowAndroidInterstitial('security_check_close');
        }}
        onAuditTarget={(target) => handleAuditTarget(target)}
      />

      <MyCityModal
        isOpen={myCityOpen}
        onClose={() => {
          setMyCityOpen(false);
          maybeShowAndroidInterstitial('my_city_close');
        }}
        loading={myCityLoading}
        location={myCityLoc}
        weather={myCityWeather}
        issPasses={issPasses}
        nearestQuake={nearestMyCityQuake}
        nearbyFlightsCount={flights.length}
        favoriteCities={favoriteCities}
        onSelectCity={(c) => handleOpenCityWeather(c)}
        onResetMyLocation={handleOpenMyCity}
        onToggleFavoriteCity={handleToggleFavoriteCity}
        onFlyWithRadar={handleFlyWithRadar}
        onAuditMyIp={() => handleAuditTarget('mi-ip')}
        onShareCity={handleShareView}
      />
    </div>
  );
}
