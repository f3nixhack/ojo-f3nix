import { useEffect, useRef } from 'react';
import * as Cesium from 'cesium';
import type {
  BaseMapMode,
  CameraFeed,
  CorrelationContext,
  CustomNoteMarker,
  CyberEvent,
  EarthquakeEvent,
  FirmsHotspot,
  FlightAircraft,
  FlyToTarget,
  GdeltNewsEvent,
  GeofenceZone,
  GpsJamZone,
  InternetOutage,
  KiwiSdrStation,
  LandingPointEntity,
  LayerKey,
  MonitoredAsset,
  NaturalEvent,
  RocketLaunchEntity,
  RulerPoint,
  SatelliteEntity,
  SelectedEntity,
  ShaderMode,
  ShipVessel,
  SpaceWeatherData,
  SubdomainNode,
  SubmarineCable,
  TorNodeEntity,
  WeatherStation,
} from '../types/geoeye';
import { buildBallisticArc, buildCameraFrustumWedge, haversineKm } from '../lib/geo';
import { createTacticalPostProcessStage } from '../lib/shaders';
import {
  AIRCRAFT_ICON,
  CUSTOM_NOTE_ICON,
  CYBER_NEWS_ICON,
  GDELT_NEWS_ICON,
  getCameraIcon,
  getEonetIcon,
  getLandingPointIcon,
  getOutageIcon,
  getSatelliteIcon,
  getShodanIcon,
  KIWI_SDR_ICON,
  MILITARY_AIRCRAFT_ICON,
  ROCKET_LAUNCH_ICON,
  SHIP_ICON,
  SUBDOMAIN_ICON,
  THREAT_ORIGIN_ICON,
  TOR_EXIT_ICON,
} from '../lib/icons';

interface Globe3DProps {
  shaderMode: ShaderMode;
  baseMap: BaseMapMode;
  activeLayers: Record<LayerKey, boolean>;
  weatherRadarTileUrl: string | null;
  globalPrecipTileUrl: string | null;
  weatherStations: WeatherStation[];
  cesiumIonToken: string;
  assets: MonitoredAsset[];
  subdomains: SubdomainNode[];
  cameras: CameraFeed[];
  threats: CyberEvent[];
  outages: InternetOutage[];
  gdeltEvents: GdeltNewsEvent[];
  ships: ShipVessel[];
  cables: SubmarineCable[];
  landingPoints: LandingPointEntity[];
  launches: RocketLaunchEntity[];
  spaceWeather: SpaceWeatherData | null;
  flightTrails: Record<string, { isMilitary: boolean; points: Array<{ lat: number; lon: number; altM: number }> }>;
  customNotes: CustomNoteMarker[];
  torNodes: TorNodeEntity[];
  gpsJamZones: GpsJamZone[];
  firmsFires: FirmsHotspot[];
  kiwiSdrStations: KiwiSdrStation[];
  satellites: SatelliteEntity[];
  flights: FlightAircraft[];
  militaryFlights: FlightAircraft[];
  earthquakes: EarthquakeEvent[];
  eonetEvents: NaturalEvent[];
  geofences: GeofenceZone[];
  rulerPoints: RulerPoint[];
  interactionMode: 'normal' | 'ruler' | 'geofence' | 'note';
  correlation: CorrelationContext | null;
  flyTo: FlyToTarget | null;
  trackCoords: {
    lat: number;
    lon: number;
    altM: number;
    rangeM: number;
    headingDeg?: number;
    mode?: 'top' | 'chase';
    label?: string;
    trailPoints?: Array<{ lat: number; lon: number; altM: number }>;
  } | null;
  onSelectEntity: (entity: SelectedEntity | null) => void;
  onGlobePickPoint?: (lat: number, lon: number) => void;
  onCursorMove?: (coords: { lat: number; lon: number; altKm: number }) => void;
  onViewportMove?: (coords: { lat: number; lon: number; altKm: number }) => void;
  onRegisterCapture?: (captureFn: (() => string | null) | null) => void;
}

const META_PROP = '__geoeyeMeta';

type DataSourceKey =
  | 'shodan'
  | 'subdomains'
  | 'cameras'
  | 'threats'
  | 'outages'
  | 'gdelt'
  | 'ships'
  | 'cables'
  | 'landingPoints'
  | 'launches'
  | 'spaceWeather'
  | 'flightTrails'
  | 'customNotes'
  | 'torNodes'
  | 'gpsJam'
  | 'firmsFires'
  | 'kiwiSdr'
  | 'satellites'
  | 'flights'
  | 'military'
  | 'earthquakes'
  | 'eonet'
  | 'weather'
  | 'geofences'
  | 'ruler'
  | 'correlation'
  | 'trackLock';

function createBaseImageryProvider(mode: BaseMapMode): Cesium.ImageryProvider {
  if (mode === 'dark') {
    return new Cesium.UrlTemplateImageryProvider({
      url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      maximumLevel: 16,
      credit: 'Esri Dark Gray Canvas',
    });
  }
  if (mode === 'topo') {
    return new Cesium.UrlTemplateImageryProvider({
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      maximumLevel: 18,
      credit: 'OpenStreetMap contributors',
    });
  }
  return new Cesium.UrlTemplateImageryProvider({
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maximumLevel: 18,
    credit: 'Esri World Imagery',
  });
}

export function Globe3D({
  shaderMode,
  baseMap,
  activeLayers,
  weatherRadarTileUrl,
  globalPrecipTileUrl,
  weatherStations,
  cesiumIonToken,
  assets,
  subdomains,
  cameras,
  threats,
  outages,
  gdeltEvents,
  ships,
  cables,
  landingPoints,
  launches,
  spaceWeather,
  flightTrails,
  customNotes,
  torNodes,
  gpsJamZones,
  firmsFires,
  kiwiSdrStations,
  satellites,
  flights,
  militaryFlights,
  earthquakes,
  eonetEvents,
  geofences,
  rulerPoints,
  interactionMode,
  correlation,
  flyTo,
  trackCoords,
  onSelectEntity,
  onGlobePickPoint,
  onCursorMove,
  onViewportMove,
  onRegisterCapture,
}: Globe3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const stageRef = useRef<Cesium.PostProcessStage | null>(null);
  const dataSourcesRef = useRef<Record<DataSourceKey, Cesium.CustomDataSource> | null>(null);
  const radarLayerRef = useRef<Cesium.ImageryLayer | null>(null);
  const nightLightsLayerRef = useRef<Cesium.ImageryLayer | null>(null);
  const buildingsTilesetRef = useRef<Cesium.Cesium3DTileset | null>(null);
  const loadedIonTokenRef = useRef<string>('');

  const onSelectRef = useRef(onSelectEntity);
  onSelectRef.current = onSelectEntity;
  const onPickRef = useRef(onGlobePickPoint);
  onPickRef.current = onGlobePickPoint;
  const onCursorRef = useRef(onCursorMove);
  onCursorRef.current = onCursorMove;
  const onViewportRef = useRef(onViewportMove);
  onViewportRef.current = onViewportMove;
  const onRegisterCaptureRef = useRef(onRegisterCapture);
  onRegisterCaptureRef.current = onRegisterCapture;
  const interactionModeRef = useRef(interactionMode);
  interactionModeRef.current = interactionMode;

  // 1. Inicializar Viewer CesiumJS
  useEffect(() => {
    if (!containerRef.current) return;

    const envIon = (import.meta.env.VITE_CESIUM_ION_TOKEN as string | undefined)?.trim();
    if (envIon) Cesium.Ion.defaultAccessToken = envIon;

    const isCompactMobile = typeof window !== 'undefined' && (window.innerWidth < 768 || window.location.hostname === 'appassets.androidplatform.net');
    const hiddenCredits = document.createElement('div');
    const viewer = new Cesium.Viewer(containerRef.current, {
      baseLayer: false,
      animation: false,
      baseLayerPicker: false,
      fullscreenButton: false,
      geocoder: false,
      homeButton: false,
      infoBox: false,
      navigationHelpButton: false,
      sceneModePicker: false,
      selectionIndicator: false,
      timeline: false,
      creditContainer: hiddenCredits,
      requestRenderMode: false,
      msaaSamples: isCompactMobile ? 1 : 2,
      contextOptions: {
        webgl: {
          preserveDrawingBuffer: !isCompactMobile,
          powerPreference: isCompactMobile ? 'default' : 'high-performance',
        },
      },
    });
    if (isCompactMobile) {
      const dpr = window.devicePixelRatio || 1;
      viewer.useBrowserRecommendedResolution = false;
      viewer.resolutionScale = Math.min(dpr, 1.85);
    }

    viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#04070f');
    viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#071020');
    viewer.scene.globe.enableLighting = false;
    viewer.scene.globe.showGroundAtmosphere = true;
    viewer.scene.globe.depthTestAgainstTerrain = true;
    viewer.scene.highDynamicRange = false;
    if (viewer.scene.skyAtmosphere) {
      viewer.scene.skyAtmosphere.brightnessShift = -0.15;
      viewer.scene.skyAtmosphere.saturationShift = 0.1;
    }

    viewer.imageryLayers.addImageryProvider(createBaseImageryProvider('satellite'));

    const keys: DataSourceKey[] = [
      'shodan',
      'subdomains',
      'cameras',
      'threats',
      'outages',
      'gdelt',
      'ships',
      'cables',
      'landingPoints',
      'launches',
      'spaceWeather',
      'flightTrails',
      'customNotes',
      'torNodes',
      'gpsJam',
      'firmsFires',
      'kiwiSdr',
      'satellites',
      'flights',
      'military',
      'earthquakes',
      'eonet',
      'weather',
      'geofences',
      'ruler',
      'correlation',
      'trackLock',
    ];
    const sources = {} as Record<DataSourceKey, Cesium.CustomDataSource>;
    keys.forEach((k) => {
      const ds = new Cesium.CustomDataSource(k);
      sources[k] = ds;
      viewer.dataSources.add(ds);
    });
    dataSourcesRef.current = sources;
    viewerRef.current = viewer;

    onRegisterCaptureRef.current?.(() => {
      if (!viewer || viewer.isDestroyed()) return null;
      viewer.render();
      try {
        return viewer.scene.canvas.toDataURL('image/png');
      } catch {
        return null;
      }
    });

    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(-54.0, -24.0, 12_500_000),
    });

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction((movement: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
      // Si el usuario está midiendo con Regla 3D o creando una Geocerca, capturar punto geodésico
      if (interactionModeRef.current !== 'normal') {
        const cart = viewer.camera.pickEllipsoid(movement.position, viewer.scene.globe.ellipsoid);
        if (cart && onPickRef.current) {
          const c = Cesium.Cartographic.fromCartesian(cart);
          onPickRef.current(Cesium.Math.toDegrees(c.latitude), Cesium.Math.toDegrees(c.longitude));
        }
        return;
      }

      const picked = viewer.scene.pick(movement.position);
      if (Cesium.defined(picked) && picked.id) {
        const entity = picked.id as Cesium.Entity & { [META_PROP]?: SelectedEntity };
        if (entity[META_PROP]) {
          onSelectRef.current(entity[META_PROP]);
        }
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    let lastMoveTs = 0;
    handler.setInputAction((movement: Cesium.ScreenSpaceEventHandler.MotionEvent) => {
      const now = performance.now();
      if (now - lastMoveTs < 85 || !onCursorRef.current) return;
      lastMoveTs = now;
      const cartesian = viewer.camera.pickEllipsoid(movement.endPosition, viewer.scene.globe.ellipsoid);
      if (!cartesian) return;
      const carto = Cesium.Cartographic.fromCartesian(cartesian);
      const camCarto = viewer.camera.positionCartographic;
      onCursorRef.current({
        lat: Cesium.Math.toDegrees(carto.latitude),
        lon: Cesium.Math.toDegrees(carto.longitude),
        altKm: Math.max(0, camCarto.height / 1000),
      });
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

    const onMoveEnd = () => {
      if (viewer.isDestroyed()) return;
      const camCarto = viewer.camera.positionCartographic;
      const centerPx = new Cesium.Cartesian2(viewer.canvas.clientWidth / 2, viewer.canvas.clientHeight / 2);
      const centerCartesian = viewer.camera.pickEllipsoid(centerPx, viewer.scene.globe.ellipsoid);
      const targetCarto = centerCartesian ? Cesium.Cartographic.fromCartesian(centerCartesian) : camCarto;
      const payload = {
        lat: Cesium.Math.toDegrees(targetCarto.latitude),
        lon: Cesium.Math.toDegrees(targetCarto.longitude),
        altKm: Math.max(0, camCarto.height / 1000),
      };
      onCursorRef.current?.(payload);
      onViewportRef.current?.(payload);
    };
    viewer.camera.moveEnd.addEventListener(onMoveEnd);

    return () => {
      onRegisterCaptureRef.current?.(null);
      viewer.camera.moveEnd.removeEventListener(onMoveEnd);
      handler.destroy();
      if (!viewer.isDestroyed()) viewer.destroy();
      viewerRef.current = null;
      dataSourcesRef.current = null;
      stageRef.current = null;
      radarLayerRef.current = null;
      nightLightsLayerRef.current = null;
      buildingsTilesetRef.current = null;
    };
  }, []);

  // 2. Capas de mapa base + Radar Meteorológico RainViewer + Luces Nocturnas NASA Black Marble (Día/Noche)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    viewer.imageryLayers.removeAll();
    radarLayerRef.current = null;
    nightLightsLayerRef.current = null;

    viewer.imageryLayers.addImageryProvider(createBaseImageryProvider(baseMap));
    if (baseMap === 'satellite') {
      viewer.imageryLayers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          maximumLevel: 16,
          credit: 'Esri Boundaries & Places',
        }),
      );
    } else if (baseMap === 'dark') {
      viewer.imageryLayers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
          maximumLevel: 16,
          credit: 'Esri Dark Gray Reference',
        }),
      );
    }

    // Capa Día/Noche solar real + Luces Nocturnas NASA VIIRS Black Marble
    viewer.scene.globe.enableLighting = activeLayers.dayNight;
    viewer.scene.globe.dynamicAtmosphereLighting = activeLayers.dayNight;
    viewer.scene.globe.dynamicAtmosphereLightingFromSun = activeLayers.dayNight;
    if (activeLayers.dayNight) {
      viewer.clock.currentTime = Cesium.JulianDate.now();
      const nightLayer = viewer.imageryLayers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
          maximumLevel: 8,
          credit: 'NASA Earthdata VIIRS Black Marble',
        }),
      );
      nightLayer.dayAlpha = 0.0;
      nightLayer.nightAlpha = 0.92;
      nightLayer.brightness = 1.6;
      nightLightsLayerRef.current = nightLayer;
    }

    // Capa Clima Mundial: NASA GIBS IMERG (100% del planeta incl. Argentina) + RainViewer Doppler
    if (activeLayers.weatherRadar) {
      if (globalPrecipTileUrl) {
        const gibsPrecip = viewer.imageryLayers.addImageryProvider(
          new Cesium.UrlTemplateImageryProvider({
            url: globalPrecipTileUrl,
            maximumLevel: 6,
            credit: 'NASA GIBS IMERG Precipitación Global',
          }),
        );
        gibsPrecip.alpha = 0.58;
      }
      if (weatherRadarTileUrl) {
        const radar = viewer.imageryLayers.addImageryProvider(
          new Cesium.UrlTemplateImageryProvider({
            url: weatherRadarTileUrl,
            maximumLevel: 10,
            credit: 'RainViewer Radar Doppler',
          }),
        );
        radar.alpha = 0.52;
        radarLayerRef.current = radar;
      }
    }
  }, [baseMap, activeLayers.dayNight, activeLayers.weatherRadar, weatherRadarTileUrl, globalPrecipTileUrl]);

  // 3. Edificios 3D OSM opcionales (activables en vivo con token gratuito de Cesium Ion)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    const effectiveToken =
      cesiumIonToken.trim() || (import.meta.env.VITE_CESIUM_ION_TOKEN as string | undefined)?.trim() || '';

    if (!activeLayers.buildings3d || !effectiveToken) {
      if (buildingsTilesetRef.current) {
        buildingsTilesetRef.current.show = false;
      }
      return;
    }

    if (buildingsTilesetRef.current && loadedIonTokenRef.current === effectiveToken) {
      buildingsTilesetRef.current.show = true;
      return;
    }

    Cesium.Ion.defaultAccessToken = effectiveToken;
    loadedIonTokenRef.current = effectiveToken;
    Cesium.createOsmBuildingsAsync()
      .then((tileset) => {
        if (viewer.isDestroyed()) return;
        if (buildingsTilesetRef.current) {
          viewer.scene.primitives.remove(buildingsTilesetRef.current);
        }
        viewer.scene.primitives.add(tileset);
        buildingsTilesetRef.current = tileset;
      })
      .catch(() => {
        // Ignorar si token es inválido
      });
  }, [activeLayers.buildings3d, cesiumIonToken]);

  // 4. Shaders tácticos GLSL
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    if (stageRef.current) {
      viewer.scene.postProcessStages.remove(stageRef.current);
      stageRef.current = null;
    }
    const nextStage = createTacticalPostProcessStage(shaderMode);
    if (nextStage) {
      viewer.scene.postProcessStages.add(nextStage);
      stageRef.current = nextStage;
    }
  }, [shaderMode]);

  // 5. Visibilidad instantánea de DataSources
  useEffect(() => {
    const sources = dataSourcesRef.current;
    if (!sources) return;
    const toggleKeys: Array<keyof typeof activeLayers & DataSourceKey> = [
      'shodan',
      'subdomains',
      'cameras',
      'threats',
      'outages',
      'gdelt',
      'ships',
      'cables',
      'landingPoints',
      'launches',
      'spaceWeather',
      'flightTrails',
      'customNotes',
      'torNodes',
      'gpsJam',
      'firmsFires',
      'kiwiSdr',
      'satellites',
      'flights',
      'military',
      'earthquakes',
      'eonet',
      'geofences',
    ];
    toggleKeys.forEach((k) => {
      sources[k].show = activeLayers[k];
    });
    sources.weather.show = activeLayers.weatherRadar;
  }, [activeLayers]);

  // 6. Vuelo animado (flyTo)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed() || !flyTo) return;
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(flyTo.lon, flyTo.lat, flyTo.height),
      orientation: {
        heading: Cesium.Math.toRadians(flyTo.headingDeg ?? 0),
        pitch: Cesium.Math.toRadians(flyTo.pitchDeg ?? -89),
        roll: 0,
      },
      duration: 1.4,
    });
  }, [flyTo]);

  // 7. Camera Lock / Seguimiento Real en Vivo (centrado exacto con lookAt + retícula y estela 3D)
  useEffect(() => {
    const viewer = viewerRef.current;
    const ds = dataSourcesRef.current?.trackLock;
    if (!viewer || viewer.isDestroyed()) return;

    if (!trackCoords) {
      if (ds) ds.entities.removeAll();
      // Liberar el marco de referencia de cámara para volver al movimiento libre del globo
      try {
        viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
      } catch {}
      return;
    }

    const targetPos = Cesium.Cartesian3.fromDegrees(trackCoords.lon, trackCoords.lat, trackCoords.altM);
    const isChase = trackCoords.mode === 'chase' && typeof trackCoords.headingDeg === 'number';
    const headingRad = isChase ? Cesium.Math.toRadians(trackCoords.headingDeg!) : 0;
    const pitchRad = Cesium.Math.toRadians(isChase ? -26 : -86);
    const rangeM = Math.max(8_000, trackCoords.rangeM);

    viewer.camera.lookAt(targetPos, new Cesium.HeadingPitchRange(headingRad, pitchRad, rangeM));

    if (ds) {
      ds.entities.removeAll();
      const lockColor = Cesium.Color.fromCssColorString('#34d399');
      // Retícula / punto luminoso exacto sobre el objetivo seguido
      ds.entities.add({
        position: targetPos,
        point: {
          pixelSize: 12,
          color: lockColor.withAlpha(0.35),
          outlineColor: lockColor,
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: trackCoords.label
          ? {
              text: `🎯 ${trackCoords.label}`,
              font: '700 11px "JetBrains Mono", monospace',
              fillColor: lockColor,
              showBackground: true,
              backgroundColor: Cesium.Color.fromCssColorString('#031712').withAlpha(0.88),
              backgroundPadding: new Cesium.Cartesian2(6, 3),
              pixelOffset: new Cesium.Cartesian2(0, -24),
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
            }
          : undefined,
      });

      // Línea vertical al suelo para referencia espacial 3D del avión
      if (trackCoords.altM > 500 && trackCoords.altM < 80_000) {
        ds.entities.add({
          polyline: {
            positions: [
              Cesium.Cartesian3.fromDegrees(trackCoords.lon, trackCoords.lat, 0),
              targetPos,
            ],
            width: 1.5,
            material: new Cesium.PolylineDashMaterialProperty({
              color: lockColor.withAlpha(0.65),
              dashLength: 10,
            }),
          },
        });
      }

      // Estela 3D brillante del recorrido en vivo del avión seguido
      const pts = trackCoords.trailPoints;
      if (pts && pts.length >= 2) {
        ds.entities.add({
          polyline: {
            positions: pts.map((p) => Cesium.Cartesian3.fromDegrees(p.lon, p.lat, p.altM)),
            width: 3,
            material: new Cesium.PolylineGlowMaterialProperty({
              glowPower: 0.25,
              color: Cesium.Color.fromCssColorString('#22d3ee').withAlpha(0.92),
            }),
          },
        });
      }
    }
  }, [trackCoords]);

  // 8. Shodan Assets
  useEffect(() => {
    const ds = dataSourcesRef.current?.shodan;
    if (!ds) return;
    ds.entities.removeAll();
    const riskColor = (risk: MonitoredAsset['risk_level']) => {
      if (risk === 'critical') return Cesium.Color.fromCssColorString('#ef4444');
      if (risk === 'high') return Cesium.Color.fromCssColorString('#f97316');
      if (risk === 'medium') return Cesium.Color.fromCssColorString('#f59e0b');
      return Cesium.Color.fromCssColorString('#10b981');
    };
    assets.forEach((asset) => {
      const col = riskColor(asset.risk_level);
      const pin = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(asset.lon, asset.lat, 180),
        billboard: {
          image: getShodanIcon(asset.risk_level),
          width: 34,
          height: 34,
          verticalOrigin: Cesium.VerticalOrigin.CENTER,
          disableDepthTestDistance: 80_000,
        },
        label: {
          text: `${asset.target} [${asset.open_ports.length}p${asset.cves.length ? ` · ${asset.cves.length} CVE` : ''}]`,
          font: '600 11px "JetBrains Mono", monospace',
          fillColor: Cesium.Color.WHITE,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#050a14').withAlpha(0.78),
          backgroundPadding: new Cesium.Cartesian2(6, 3),
          pixelOffset: new Cesium.Cartesian2(0, -28),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 6_500_000),
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      pin[META_PROP] = { kind: 'asset', data: asset };

      const ring = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(asset.lon, asset.lat, 50),
        ellipse: {
          semiMajorAxis: asset.cves.length > 0 ? 45000 : 25000,
          semiMinorAxis: asset.cves.length > 0 ? 45000 : 25000,
          material: col.withAlpha(0.16),
          outline: true,
          outlineColor: col.withAlpha(0.85),
          outlineWidth: 2,
          height: 20,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ring[META_PROP] = { kind: 'asset', data: asset };
    });
  }, [assets]);

  // 9. Mapa 3D de Subdominios e Infraestructura
  useEffect(() => {
    const ds = dataSourcesRef.current?.subdomains;
    if (!ds) return;
    ds.entities.removeAll();
    const violet = Cesium.Color.fromCssColorString('#818cf8');
    subdomains.forEach((node) => {
      const arcPts = buildBallisticArc(node.rootLat, node.rootLon, node.lat, node.lon, 24);
      const coords: number[] = [];
      arcPts.forEach((p) => coords.push(p.lon, p.lat, p.height * 0.55));
      ds.entities.add({
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(coords),
          width: 2.2,
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: 0.25,
            color: violet.withAlpha(0.85),
          }),
        },
      });
      const pin = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(node.lon, node.lat, 180),
        billboard: {
          image: SUBDOMAIN_ICON,
          width: 24,
          height: 24,
          disableDepthTestDistance: 80_000,
        },
        label: {
          text: node.subdomain,
          font: '500 10px "JetBrains Mono", monospace',
          fillColor: Cesium.Color.fromCssColorString('#c7d2fe'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#0c1026').withAlpha(0.8),
          backgroundPadding: new Cesium.Cartesian2(5, 2),
          pixelOffset: new Cesium.Cartesian2(0, -18),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 4_500_000),
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      pin[META_PROP] = { kind: 'subdomain', data: node };
    });
  }, [subdomains]);

  // 10. Cámaras + Conos 3D
  useEffect(() => {
    const ds = dataSourcesRef.current?.cameras;
    if (!ds) return;
    ds.entities.removeAll();
    cameras.forEach((cam) => {
      const isOwn = cam.category === 'own_cctv';
      const coneColor = isOwn
        ? Cesium.Color.fromCssColorString('#a855f7')
        : Cesium.Color.fromCssColorString('#22d3ee');
      const pin = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(cam.lon, cam.lat, Math.min(350, Math.max(80, cam.altitude_m))),
        billboard: {
          image: getCameraIcon(isOwn),
          width: 30,
          height: 30,
          disableDepthTestDistance: 80_000,
        },
        label: {
          text: `CAM · ${cam.name}`,
          font: '600 10px "Inter", sans-serif',
          fillColor: coneColor,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#050a14').withAlpha(0.78),
          backgroundPadding: new Cesium.Cartesian2(5, 2),
          pixelOffset: new Cesium.Cartesian2(0, 24),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 2_200_000),
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      pin[META_PROP] = { kind: 'camera', data: cam };

      const effectiveRange = Math.max(cam.range_m, 1400);
      const wedge = buildCameraFrustumWedge(cam.lat, cam.lon, cam.heading_deg, cam.fov_deg, effectiveRange, 8);
      const polygonDegrees: number[] = [];
      wedge.forEach((p) => polygonDegrees.push(p.lon, p.lat));
      const frustum = ds.entities.add({
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(polygonDegrees),
          material: coneColor.withAlpha(0.22),
          outline: true,
          outlineColor: coneColor.withAlpha(0.9),
          outlineWidth: 1.8,
          height: 30,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      frustum[META_PROP] = { kind: 'camera', data: cam };
    });
  }, [cameras]);

  // 11. Amenazas Ciber / Honeypot
  useEffect(() => {
    const ds = dataSourcesRef.current?.threats;
    if (!ds) return;
    ds.entities.removeAll();
    threats.forEach((ev) => {
      const col =
        ev.severity === 'critical'
          ? Cesium.Color.fromCssColorString('#ef4444')
          : ev.severity === 'high'
            ? Cesium.Color.fromCssColorString('#f97316')
            : Cesium.Color.fromCssColorString('#facc15');
      const arcPts = buildBallisticArc(ev.source_lat, ev.source_lon, ev.target_lat, ev.target_lon, 28);
      const coords: number[] = [];
      arcPts.forEach((p) => coords.push(p.lon, p.lat, p.height));
      const arc = ds.entities.add({
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(coords),
          width: 3,
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: 0.28,
            taperPower: 0.65,
            color: col.withAlpha(0.92),
          }),
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      arc[META_PROP] = { kind: 'threat', data: ev };

      const originPin = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(ev.source_lon, ev.source_lat, 180),
        billboard: {
          image: THREAT_ORIGIN_ICON,
          width: 24,
          height: 24,
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      originPin[META_PROP] = { kind: 'threat', data: ev };
    });
  }, [threats]);

  // 12. Cortes de Internet Globales (IODA / BGP)
  useEffect(() => {
    const ds = dataSourcesRef.current?.outages;
    if (!ds) return;
    ds.entities.removeAll();
    outages.forEach((o) => {
      const col =
        o.level === 'critical'
          ? Cesium.Color.fromCssColorString('#ef4444')
          : Cesium.Color.fromCssColorString('#f59e0b');
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(o.lon, o.lat, 200),
        billboard: {
          image: getOutageIcon(o.level),
          width: 28,
          height: 28,
          disableDepthTestDistance: 80_000,
        },
        label: {
          text: `IODA ${o.datasource.toUpperCase()} · ${o.entityName}`,
          font: '600 10px "JetBrains Mono", monospace',
          fillColor: col,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#14070a').withAlpha(0.82),
          backgroundPadding: new Cesium.Cartesian2(5, 2),
          pixelOffset: new Cesium.Cartesian2(0, -22),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 7_000_000),
          disableDepthTestDistance: 80_000,
        },
        ellipse: {
          semiMajorAxis: 140_000,
          semiMinorAxis: 140_000,
          material: col.withAlpha(0.16),
          outline: true,
          outlineColor: col.withAlpha(0.85),
          outlineWidth: 2,
          height: 40,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'outage', data: o };
    });
  }, [outages]);

  // 13. Noticias de Ciberseguridad & Mundo en Español
  useEffect(() => {
    const ds = dataSourcesRef.current?.gdelt;
    if (!ds) return;
    ds.entities.removeAll();
    gdeltEvents.forEach((ev) => {
      const isCyber = ev.category === 'Ciberseguridad';
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(ev.lon, ev.lat, 200),
        billboard: {
          image: isCyber ? CYBER_NEWS_ICON : GDELT_NEWS_ICON,
          width: isCyber ? 28 : 25,
          height: isCyber ? 28 : 25,
          disableDepthTestDistance: 80_000,
        },
        label: {
          text: `${isCyber ? 'CIBER · ' : ''}${ev.locationName}: ${ev.title.slice(0, 32)}…`,
          font: '500 10px "Inter", sans-serif',
          fillColor: Cesium.Color.fromCssColorString(isCyber ? '#67e8f9' : '#f9a8d4'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString(isCyber ? '#061926' : '#160a24').withAlpha(0.84),
          backgroundPadding: new Cesium.Cartesian2(5, 2),
          pixelOffset: new Cesium.Cartesian2(0, -21),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 4_500_000),
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'gdelt', data: ev };
    });
  }, [gdeltEvents]);

  // 14. Tráfico Marítimo AIS (Barcos en Vivo)
  useEffect(() => {
    const ds = dataSourcesRef.current?.ships;
    if (!ds) return;
    ds.entities.removeAll();
    ships.forEach((ship) => {
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(ship.lon, ship.lat, 120),
        billboard: {
          image: SHIP_ICON,
          width: 20,
          height: 20,
          rotation: -Cesium.Math.toRadians(ship.heading || 0),
          alignedAxis: Cesium.Cartesian3.UNIT_Z,
        },
        label: {
          text: `${ship.name} (${ship.speedKt} kt)`,
          font: '500 10px "JetBrains Mono", monospace',
          fillColor: Cesium.Color.fromCssColorString('#5eead4'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#041517').withAlpha(0.75),
          backgroundPadding: new Cesium.Cartesian2(4, 2),
          pixelOffset: new Cesium.Cartesian2(0, -16),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 450_000),
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'ship', data: ship };
    });
  }, [ships]);

  // 15. Cables Submarinos
  useEffect(() => {
    const ds = dataSourcesRef.current?.cables;
    if (!ds) return;
    ds.entities.removeAll();
    cables.forEach((cable) => {
      const col = Cesium.Color.fromCssColorString(cable.color || '#22d3ee').withAlpha(0.5);
      cable.lines.forEach((line) => {
        if (!Array.isArray(line) || line.length < 2) return;
        const flat: number[] = [];
        for (const pt of line) {
          if (Array.isArray(pt) && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
            flat.push(pt[0], pt[1]);
          }
        }
        if (flat.length < 4) return;
        const ent = ds.entities.add({
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArray(flat),
            width: 1.6,
            material: col,
          },
        }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
        ent[META_PROP] = { kind: 'cable', data: cable };
      });
    });
  }, [cables]);

  // 16. Satélites SGP4
  useEffect(() => {
    const ds = dataSourcesRef.current?.satellites;
    if (!ds) return;
    ds.entities.removeAll();
    satellites.forEach((sat) => {
      const col = sat.featured
        ? Cesium.Color.fromCssColorString('#facc15')
        : Cesium.Color.fromCssColorString('#94a3b8');
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(sat.lon, sat.lat, sat.altKm * 1000),
        billboard: {
          image: getSatelliteIcon(sat.featured),
          width: sat.featured ? 28 : 20,
          height: sat.featured ? 28 : 20,
        },
        label: sat.featured
          ? {
              text: `${sat.name} (${Math.round(sat.altKm)} km)`,
              font: '600 10px "JetBrains Mono", monospace',
              fillColor: col,
              outlineColor: Cesium.Color.BLACK,
              outlineWidth: 2,
              style: Cesium.LabelStyle.FILL_AND_OUTLINE,
              pixelOffset: new Cesium.Cartesian2(0, -18),
            }
          : undefined,
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'satellite', data: sat };

      if (sat.featured && sat.orbitPath && sat.orbitPath.length > 2) {
        const orbitCoords: number[] = [];
        sat.orbitPath.forEach((p) => orbitCoords.push(p.lon, p.lat, p.altKm * 1000));
        ds.entities.add({
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights(orbitCoords),
            width: 1.25,
            material: col.withAlpha(0.36),
          },
        });
      }
    });
  }, [satellites]);

  // 17. Vuelos Civiles ADS-B + Estela vertical 3D
  useEffect(() => {
    const ds = dataSourcesRef.current?.flights;
    if (!ds) return;
    ds.entities.removeAll();
    const trailCol = Cesium.Color.fromCssColorString('#38bdf8').withAlpha(0.28);
    flights.forEach((fl) => {
      const altM = Math.max(600, fl.alt_ft * 0.3048);
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(fl.lon, fl.lat, altM),
        billboard: {
          image: AIRCRAFT_ICON,
          width: 22,
          height: 22,
          rotation: -Cesium.Math.toRadians(fl.heading || 0),
          alignedAxis: Cesium.Cartesian3.UNIT_Z,
        },
        label: {
          text: fl.callsign,
          font: '500 10px "JetBrains Mono", monospace',
          fillColor: Cesium.Color.fromCssColorString('#7dd3fc'),
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cesium.Cartesian2(0, -15),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 550_000),
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'flight', data: fl };

      ds.entities.add({
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([fl.lon, fl.lat, altM, fl.lon, fl.lat, 0]),
          width: 1,
          material: trailCol,
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 450_000),
        },
      });
    });
  }, [flights]);

  // 18. Vuelos Militares / Gobierno Públicos (`adsb.lol/v2/mil`)
  useEffect(() => {
    const ds = dataSourcesRef.current?.military;
    if (!ds) return;
    ds.entities.removeAll();
    const milTrail = Cesium.Color.fromCssColorString('#f59e0b').withAlpha(0.42);
    militaryFlights.forEach((fl) => {
      const altM = Math.max(800, fl.alt_ft * 0.3048);
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(fl.lon, fl.lat, altM),
        billboard: {
          image: MILITARY_AIRCRAFT_ICON,
          width: 25,
          height: 25,
          rotation: -Cesium.Math.toRadians(fl.heading || 0),
          alignedAxis: Cesium.Cartesian3.UNIT_Z,
        },
        label: {
          text: `MIL · ${fl.callsign} (${fl.aircraft_type})`,
          font: '600 10px "JetBrains Mono", monospace',
          fillColor: Cesium.Color.fromCssColorString('#fbbf24'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#1c1005').withAlpha(0.8),
          backgroundPadding: new Cesium.Cartesian2(4, 2),
          pixelOffset: new Cesium.Cartesian2(0, -18),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 2_800_000),
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'flight', data: { ...fl, isMilitary: true } };

      ds.entities.add({
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([fl.lon, fl.lat, altM, fl.lon, fl.lat, 0]),
          width: 1.2,
          material: milTrail,
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 1_400_000),
        },
      });
    });
  }, [militaryFlights]);

  // 19. Sismos USGS
  useEffect(() => {
    const ds = dataSourcesRef.current?.earthquakes;
    if (!ds) return;
    ds.entities.removeAll();
    earthquakes.forEach((eq) => {
      const col =
        eq.magnitude >= 5.5
          ? Cesium.Color.fromCssColorString('#ef4444')
          : eq.magnitude >= 4.0
            ? Cesium.Color.fromCssColorString('#f97316')
            : Cesium.Color.fromCssColorString('#facc15');
      const radiusM = Math.max(30_000, Math.pow(eq.magnitude, 2.7) * 2800);
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(eq.lon, eq.lat, 50),
        ellipse: {
          semiMajorAxis: radiusM,
          semiMinorAxis: radiusM,
          material: col.withAlpha(0.2),
          outline: true,
          outlineColor: col.withAlpha(0.9),
          outlineWidth: 2,
          height: 30,
        },
        point: {
          pixelSize: Math.max(6, eq.magnitude * 2.2),
          color: col,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 1.5,
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'earthquake', data: eq };
    });
  }, [earthquakes]);

  // 20. NASA EONET
  useEffect(() => {
    const ds = dataSourcesRef.current?.eonet;
    if (!ds) return;
    ds.entities.removeAll();
    eonetEvents.forEach((ev) => {
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(ev.lon, ev.lat, 200),
        billboard: {
          image: getEonetIcon(ev.category),
          width: 24,
          height: 24,
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'eonet', data: ev };
    });
  }, [eonetEvents]);

  // 20b. Estaciones de Clima Mundial en Vivo (Open-Meteo — 29 ciudades en todo el planeta)
  useEffect(() => {
    const ds = dataSourcesRef.current?.weather;
    if (!ds) return;
    ds.entities.removeAll();
    weatherStations.forEach((st) => {
      const col =
        st.precipitationMm > 0.2 || st.weatherCode >= 61
          ? Cesium.Color.fromCssColorString('#38bdf8')
          : st.tempC >= 30
            ? Cesium.Color.fromCssColorString('#fb923c')
            : st.tempC <= 8
              ? Cesium.Color.fromCssColorString('#a5f3fc')
              : Cesium.Color.fromCssColorString('#7dd3fc');
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(st.lon, st.lat, 200),
        point: {
          pixelSize: 8,
          color: col,
          outlineColor: Cesium.Color.fromCssColorString('#04101d'),
          outlineWidth: 2,
          disableDepthTestDistance: 120_000,
        },
        label: {
          text: `${st.emoji} ${Math.round(st.tempC)}°C · ${st.city}`,
          font: '600 11px "Inter", sans-serif',
          fillColor: col,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#041222').withAlpha(0.86),
          backgroundPadding: new Cesium.Cartesian2(6, 3),
          pixelOffset: new Cesium.Cartesian2(0, -18),
          disableDepthTestDistance: 120_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'weather', data: st };
    });
  }, [weatherStations]);

  // 21. Geocercas (Geofencing)
  useEffect(() => {
    const ds = dataSourcesRef.current?.geofences;
    if (!ds) return;
    ds.entities.removeAll();
    const emerald = Cesium.Color.fromCssColorString('#10b981');
    geofences.forEach((g) => {
      ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 90),
        ellipse: {
          semiMajorAxis: g.radiusKm * 1000,
          semiMinorAxis: g.radiusKm * 1000,
          material: emerald.withAlpha(0.11),
          outline: true,
          outlineColor: emerald.withAlpha(0.95),
          outlineWidth: 2.5,
          height: 60,
        },
        label: {
          text: `GEOCERCA · ${g.name} (${g.radiusKm} km)`,
          font: '700 10px "JetBrains Mono", monospace',
          fillColor: Cesium.Color.fromCssColorString('#6ee7b7'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#041c14').withAlpha(0.85),
          backgroundPadding: new Cesium.Cartesian2(6, 3),
          pixelOffset: new Cesium.Cartesian2(0, -16),
          disableDepthTestDistance: 80_000,
        },
      });
    });
  }, [geofences]);

  // 22. Regla de Medición 3D (Distance Ruler)
  useEffect(() => {
    const ds = dataSourcesRef.current?.ruler;
    if (!ds) return;
    ds.entities.removeAll();
    if (rulerPoints.length === 0) return;

    const cyan = Cesium.Color.fromCssColorString('#22d3ee');
    let cumulativeKm = 0;
    const flat: number[] = [];

    rulerPoints.forEach((pt, idx) => {
      flat.push(pt.lon, pt.lat);
      if (idx > 0) {
        cumulativeKm += haversineKm(rulerPoints[idx - 1].lat, rulerPoints[idx - 1].lon, pt.lat, pt.lon);
      }
      ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat, 120),
        point: {
          pixelSize: 9,
          color: cyan,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
          disableDepthTestDistance: 80_000,
        },
        label: {
          text: idx === 0 ? 'INICIO' : `${cumulativeKm.toFixed(1)} km (${(cumulativeKm * 0.539957).toFixed(1)} NM)`,
          font: '700 11px "JetBrains Mono", monospace',
          fillColor: cyan,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#040c18').withAlpha(0.9),
          backgroundPadding: new Cesium.Cartesian2(6, 3),
          pixelOffset: new Cesium.Cartesian2(0, -22),
          disableDepthTestDistance: 80_000,
        },
      });
    });

    if (flat.length >= 4) {
      ds.entities.add({
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArray(flat),
          width: 3,
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: 0.25,
            color: cyan,
          }),
          clampToGround: false,
        },
      });
    }
  }, [rulerPoints]);

  // 23. Correlación Espacial
  useEffect(() => {
    const ds = dataSourcesRef.current?.correlation;
    if (!ds) return;
    ds.entities.removeAll();
    if (!correlation) return;
    const cyan = Cesium.Color.fromCssColorString('#22d3ee');
    ds.entities.add({
      position: Cesium.Cartesian3.fromDegrees(correlation.lon, correlation.lat, 100),
      ellipse: {
        semiMajorAxis: correlation.radiusKm * 1000,
        semiMinorAxis: correlation.radiusKm * 1000,
        material: cyan.withAlpha(0.12),
        outline: true,
        outlineColor: cyan.withAlpha(0.95),
        outlineWidth: 2.5,
        height: 80,
      },
      label: {
        text: `RADAR ${correlation.radiusKm} KM · ${correlation.matches.length} HALLAZGOS`,
        font: '700 11px "JetBrains Mono", monospace',
        fillColor: cyan,
        showBackground: true,
        backgroundColor: Cesium.Color.fromCssColorString('#040c18').withAlpha(0.86),
        backgroundPadding: new Cesium.Cartesian2(7, 4),
        pixelOffset: new Cesium.Cartesian2(0, -48),
        disableDepthTestDistance: 80_000,
      },
    });
  }, [correlation]);

  // 24. Estaciones de Cables Submarinos & IXPs (Infraestructura Crítica)
  useEffect(() => {
    const ds = dataSourcesRef.current?.landingPoints;
    if (!ds) return;
    ds.entities.removeAll();
    landingPoints.forEach((lp) => {
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(lp.lon, lp.lat, 180),
        billboard: {
          image: getLandingPointIcon(lp.kind),
          width: lp.kind === 'ixp' ? 26 : 20,
          height: lp.kind === 'ixp' ? 26 : 20,
          disableDepthTestDistance: 80_000,
        },
        label: {
          text: lp.kind === 'ixp' ? `IXP · ${lp.name}` : lp.name,
          font: lp.kind === 'ixp' ? '700 10px "JetBrains Mono", monospace' : '600 9.5px "Inter", sans-serif',
          fillColor:
            lp.kind === 'ixp'
              ? Cesium.Color.fromCssColorString('#d8b4fe')
              : Cesium.Color.fromCssColorString('#5eead4'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#060b16').withAlpha(0.84),
          backgroundPadding: new Cesium.Cartesian2(5, 2),
          pixelOffset: new Cesium.Cartesian2(0, -18),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, lp.kind === 'ixp' ? 12_000_000 : 3_200_000),
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'landing', data: lp };
    });
  }, [landingPoints]);

  // 25. Próximos Lanzamientos Espaciales (Launch Library 2)
  useEffect(() => {
    const ds = dataSourcesRef.current?.launches;
    if (!ds) return;
    ds.entities.removeAll();
    launches.forEach((ln) => {
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(ln.lon, ln.lat, 200),
        billboard: {
          image: ROCKET_LAUNCH_ICON,
          width: 30,
          height: 30,
          disableDepthTestDistance: 80_000,
        },
        label: {
          text: `🚀 ${ln.name.split('|')[0].trim()} · ${ln.provider}`,
          font: '600 10px "JetBrains Mono", monospace',
          fillColor: Cesium.Color.fromCssColorString('#fdba74'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#1c0d04').withAlpha(0.86),
          backgroundPadding: new Cesium.Cartesian2(6, 3),
          pixelOffset: new Cesium.Cartesian2(0, -22),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 14_000_000),
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'launch', data: ln };
    });
  }, [launches]);

  // 26. Clima Espacial NOAA SWPC — Óvalo Auroral 3D (Norte y Sur)
  useEffect(() => {
    const ds = dataSourcesRef.current?.spaceWeather;
    if (!ds) return;
    ds.entities.removeAll();
    if (!spaceWeather) return;

    const auroraColor =
      spaceWeather.kpIndex >= 6
        ? Cesium.Color.fromCssColorString('#f43f5e')
        : spaceWeather.kpIndex >= 4
          ? Cesium.Color.fromCssColorString('#f59e0b')
          : Cesium.Color.fromCssColorString('#34d399');

    const buildAuroraRing = (latSign: 1 | -1) => {
      const lat = latSign * spaceWeather.auroraLatDeg;
      const coords: number[] = [];
      for (let lon = -180; lon <= 180; lon += 5) {
        coords.push(lon, lat, 115_000);
      }
      ds.entities.add({
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(coords),
          width: spaceWeather.kpIndex >= 5 ? 5 : 3.5,
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: 0.35,
            color: auroraColor.withAlpha(0.82),
          }),
        },
      });
      ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(latSign === 1 ? -40 : -65, lat, 140_000),
        label: {
          text: `${latSign === 1 ? 'AURORA BOREAL' : 'AURORA AUSTRAL'} · Kp ${spaceWeather.kpIndex.toFixed(1)} (${spaceWeather.stormLevelEs})`,
          font: '700 10.5px "JetBrains Mono", monospace',
          fillColor: auroraColor,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#050a14').withAlpha(0.85),
          backgroundPadding: new Cesium.Cartesian2(6, 3),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 22_000_000),
        },
      });
    };

    buildAuroraRing(1);
    buildAuroraRing(-1);
  }, [spaceWeather]);

  // 27. Rastros 3D de Vuelos (Flight Trails acumulados en vivo)
  useEffect(() => {
    const ds = dataSourcesRef.current?.flightTrails;
    if (!ds) return;
    ds.entities.removeAll();
    const civilMat = new Cesium.PolylineGlowMaterialProperty({
      glowPower: 0.2,
      color: Cesium.Color.fromCssColorString('#38bdf8').withAlpha(0.75),
    });
    const milMat = new Cesium.PolylineGlowMaterialProperty({
      glowPower: 0.25,
      color: Cesium.Color.fromCssColorString('#fbbf24').withAlpha(0.85),
    });
    Object.values(flightTrails).forEach((trail) => {
      if (trail.points.length < 2) return;
      const flat: number[] = [];
      trail.points.forEach((p) => {
        flat.push(p.lon, p.lat, Math.max(800, p.altM));
      });
      ds.entities.add({
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat),
          width: trail.isMilitary ? 2.6 : 1.8,
          material: trail.isMilitary ? milMat : civilMat,
        },
      });
    });
  }, [flightTrails]);

  // 28. Notas y Marcadores Propios
  useEffect(() => {
    const ds = dataSourcesRef.current?.customNotes;
    if (!ds) return;
    ds.entities.removeAll();
    customNotes.forEach((note) => {
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(note.lon, note.lat, 180),
        billboard: {
          image: CUSTOM_NOTE_ICON,
          width: 28,
          height: 28,
          disableDepthTestDistance: 80_000,
        },
        label: {
          text: `📌 ${note.title}`,
          font: '600 10.5px "Inter", sans-serif',
          fillColor: Cesium.Color.fromCssColorString('#fde047'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#1c1905').withAlpha(0.88),
          backgroundPadding: new Cesium.Cartesian2(6, 3),
          pixelOffset: new Cesium.Cartesian2(0, -20),
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'note', data: note };
    });
  }, [customNotes]);

  // 29. Nodos de Salida Tor en Vivo (Onionoo)
  useEffect(() => {
    const ds = dataSourcesRef.current?.torNodes;
    if (!ds) return;
    ds.entities.removeAll();
    torNodes.forEach((node) => {
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(node.lon, node.lat, 180),
        billboard: {
          image: TOR_EXIT_ICON,
          width: 22,
          height: 22,
          disableDepthTestDistance: 80_000,
        },
        label: {
          text: `TOR · ${node.nickname} (${node.bandwidthMbps} Mbps)`,
          font: '600 9.5px "JetBrains Mono", monospace',
          fillColor: Cesium.Color.fromCssColorString('#d8b4fe'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#1e0836').withAlpha(0.86),
          backgroundPadding: new Cesium.Cartesian2(5, 2),
          pixelOffset: new Cesium.Cartesian2(0, -18),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 3_600_000),
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'tor', data: node };
    });
  }, [torNodes]);

  // 30. Zonas de Interferencia / Jamming GPS (GPSJam H3 Hexágonos reales)
  useEffect(() => {
    const ds = dataSourcesRef.current?.gpsJam;
    if (!ds) return;
    ds.entities.removeAll();
    const highCol = Cesium.Color.fromCssColorString('#ef4444');
    const medCol = Cesium.Color.fromCssColorString('#f59e0b');
    gpsJamZones.forEach((z) => {
      if (!z.boundary || z.boundary.length < 3) return;
      const flat: number[] = [];
      z.boundary.forEach(([bLat, bLon]) => {
        flat.push(bLon, bLat);
      });
      const col = z.level === 'high' ? highCol : medCol;
      const ent = ds.entities.add({
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(flat),
          material: col.withAlpha(z.level === 'high' ? 0.34 : 0.22),
          outline: true,
          outlineColor: col.withAlpha(0.9),
          outlineWidth: 1.5,
          height: 400,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'gpsjam', data: z };
    });
  }, [gpsJamZones]);

  // 31. Focos de Incendio Satelitales (NASA FIRMS MODIS 24h — puntos limpios sin etiquetas encimadas)
  useEffect(() => {
    const ds = dataSourcesRef.current?.firmsFires;
    if (!ds) return;
    ds.entities.removeAll();
    const intenseCol = Cesium.Color.fromCssColorString('#ef4444');
    const medCol = Cesium.Color.fromCssColorString('#f97316');
    const warmCol = Cesium.Color.fromCssColorString('#facc15');
    firmsFires.forEach((f) => {
      const col = f.frpMw >= 80 ? intenseCol : f.frpMw >= 30 ? medCol : warmCol;
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(f.lon, f.lat, 180),
        point: {
          pixelSize: f.frpMw >= 80 ? 8 : f.frpMw >= 30 ? 6.5 : 5,
          color: col,
          outlineColor: Cesium.Color.fromCssColorString('#1c0802'),
          outlineWidth: 1.2,
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'fire', data: f };
    });
  }, [firmsFires]);

  // 32. Receptores de Radio Onda Corta / Aviación (KiwiSDR públicos)
  useEffect(() => {
    const ds = dataSourcesRef.current?.kiwiSdr;
    if (!ds) return;
    ds.entities.removeAll();
    kiwiSdrStations.forEach((st) => {
      const ent = ds.entities.add({
        position: Cesium.Cartesian3.fromDegrees(st.lon, st.lat, 180),
        billboard: {
          image: KIWI_SDR_ICON,
          width: 22,
          height: 22,
          disableDepthTestDistance: 80_000,
        },
        label: {
          text: `SDR · ${st.location.slice(0, 26)}`,
          font: '600 9.5px "JetBrains Mono", monospace',
          fillColor: Cesium.Color.fromCssColorString('#5eead4'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#041c1a').withAlpha(0.86),
          backgroundPadding: new Cesium.Cartesian2(5, 2),
          pixelOffset: new Cesium.Cartesian2(0, -18),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 2_600_000),
          disableDepthTestDistance: 80_000,
        },
      }) as Cesium.Entity & { [META_PROP]?: SelectedEntity };
      ent[META_PROP] = { kind: 'sdr', data: st };
    });
  }, [kiwiSdrStations]);

  return (
    <div className={`relative w-full h-full ${interactionMode !== 'normal' ? 'cursor-crosshair' : ''}`}>
      <div ref={containerRef} className="w-full h-full" />
      {shaderMode !== 'standard' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`w-48 h-48 rounded-full border border-dashed opacity-25 ${
              shaderMode === 'nvg'
                ? 'border-emerald-400'
                : shaderMode === 'flir'
                  ? 'border-orange-400'
                  : 'border-cyan-400'
            }`}
          />
        </div>
      )}
    </div>
  );
}
