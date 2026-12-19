-- =============================================================================
-- GeoEye F3nix — Esquema PostgreSQL + PostGIS + RLS + Realtime
-- Plan 100% Gratuito de Supabase ($0/mes, sin tarjeta de crédito)
--
-- Instrucciones:
-- 1. Creá un proyecto gratis en https://supabase.com/dashboard
-- 2. Abrí "SQL Editor" -> "New Query", pegá este archivo y presioná "Run".
-- 3. Copiá tu Project URL y Anon Key en `.env.local` del proyecto.
-- =============================================================================

-- 1. Extensiones geoespaciales y UUID
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 2. Activos Monitoreados (Tus IPs / Dominios propios auditados con Shodan InternetDB)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.monitored_assets (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  label           text NOT NULL,
  target          text NOT NULL,
  ip_address      inet NOT NULL,
  asset_type      text NOT NULL DEFAULT 'vps'
                  CHECK (asset_type IN ('vps', 'home', 'office', 'cloud', 'dns', 'custom')),
  country_code    text,
  city            text,
  org             text,
  asn             text,
  lat             double precision NOT NULL,
  lon             double precision NOT NULL,
  location        geography(Point, 4326) GENERATED ALWAYS AS (
                    ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography
                  ) STORED,
  open_ports      integer[] NOT NULL DEFAULT '{}',
  cves            text[] NOT NULL DEFAULT '{}',
  cpes            text[] NOT NULL DEFAULT '{}',
  tags            text[] NOT NULL DEFAULT '{}',
  hostnames       text[] NOT NULL DEFAULT '{}',
  ssl_expires_at  timestamptz,
  ssl_issuer      text,
  risk_level      text NOT NULL DEFAULT 'low'
                  CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  is_public       boolean NOT NULL DEFAULT false,
  last_scanned_at timestamptz NOT NULL DEFAULT now(),
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_monitored_assets_location
  ON public.monitored_assets USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_monitored_assets_user
  ON public.monitored_assets (user_id);

-- -----------------------------------------------------------------------------
-- 3. Historial de Snapshots Shodan (para detectar nuevos puertos o CVEs en el tiempo)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shodan_snapshots (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id    uuid REFERENCES public.monitored_assets(id) ON DELETE CASCADE,
  user_id     uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  ip_address  inet NOT NULL,
  open_ports  integer[] NOT NULL DEFAULT '{}',
  cves        text[] NOT NULL DEFAULT '{}',
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  scanned_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shodan_snapshots_asset
  ON public.shodan_snapshots (asset_id, scanned_at DESC);

-- -----------------------------------------------------------------------------
-- 4. Cámaras Públicas y Propias (YouTube Live, Tránsito, WebRTC MediaMTX / go2rtc)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cameras (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  name        text NOT NULL,
  city        text,
  country     text,
  category    text NOT NULL DEFAULT 'public'
              CHECK (category IN ('public', 'traffic', 'space', 'nature', 'own_cctv')),
  stream_type text NOT NULL DEFAULT 'youtube'
              CHECK (stream_type IN ('youtube', 'webrtc', 'hls', 'mjpeg', 'iframe')),
  stream_url  text NOT NULL,
  lat         double precision NOT NULL,
  lon         double precision NOT NULL,
  altitude_m  double precision NOT NULL DEFAULT 35,
  heading_deg double precision NOT NULL DEFAULT 0,
  fov_deg     double precision NOT NULL DEFAULT 65,
  range_m     double precision NOT NULL DEFAULT 900,
  location    geography(Point, 4326) GENERATED ALWAYS AS (
                ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography
              ) STORED,
  is_public   boolean NOT NULL DEFAULT false,
  ai_enabled  boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cameras_location
  ON public.cameras USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_cameras_user
  ON public.cameras (user_id);

-- -----------------------------------------------------------------------------
-- 5. Eventos Ciber / Honeypot (Cowrie SSH / T-Pot / Feeds de Amenazas en vivo)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cyber_events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  source_ip       inet NOT NULL,
  source_lat      double precision NOT NULL,
  source_lon      double precision NOT NULL,
  source_country  text,
  target_asset_id uuid REFERENCES public.monitored_assets(id) ON DELETE SET NULL,
  target_lat      double precision NOT NULL,
  target_lon      double precision NOT NULL,
  event_type      text NOT NULL DEFAULT 'ssh_bruteforce'
                  CHECK (event_type IN ('ssh_bruteforce', 'port_scan', 'http_exploit', 'botnet_c2', 'bgp_anomaly')),
  severity        text NOT NULL DEFAULT 'medium'
                  CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  dest_port       integer,
  protocol        text NOT NULL DEFAULT 'TCP',
  payload_summary text,
  source_location geography(Point, 4326) GENERATED ALWAYS AS (
                    ST_SetSRID(ST_MakePoint(source_lon, source_lat), 4326)::geography
                  ) STORED,
  is_public       boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cyber_events_source_loc
  ON public.cyber_events USING GIST (source_location);
CREATE INDEX IF NOT EXISTS idx_cyber_events_created
  ON public.cyber_events (created_at DESC);

-- -----------------------------------------------------------------------------
-- 6. Caché para Edge Functions (evita rate-limits en APIs gratuitas)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.feed_cache (
  cache_key  text PRIMARY KEY,
  payload    jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 7. Row Level Security (RLS) — Privacidad Zero-Trust por usuario
-- =============================================================================
ALTER TABLE public.monitored_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shodan_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cameras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cyber_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feed_cache ENABLE ROW LEVEL SECURITY;

-- monitored_assets
DROP POLICY IF EXISTS "assets_select_own_or_public" ON public.monitored_assets;
CREATE POLICY "assets_select_own_or_public"
  ON public.monitored_assets FOR SELECT
  TO anon, authenticated
  USING (is_public = true OR (select auth.uid()) = user_id);

DROP POLICY IF EXISTS "assets_insert_own" ON public.monitored_assets;
CREATE POLICY "assets_insert_own"
  ON public.monitored_assets FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "assets_update_own" ON public.monitored_assets;
CREATE POLICY "assets_update_own"
  ON public.monitored_assets FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "assets_delete_own" ON public.monitored_assets;
CREATE POLICY "assets_delete_own"
  ON public.monitored_assets FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- shodan_snapshots
DROP POLICY IF EXISTS "snapshots_select_own" ON public.shodan_snapshots;
CREATE POLICY "snapshots_select_own"
  ON public.shodan_snapshots FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "snapshots_insert_own" ON public.shodan_snapshots;
CREATE POLICY "snapshots_insert_own"
  ON public.shodan_snapshots FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

-- cameras (tus cámaras privadas RTSP/WebRTC SOLO las ves vos)
DROP POLICY IF EXISTS "cameras_select_own_or_public" ON public.cameras;
CREATE POLICY "cameras_select_own_or_public"
  ON public.cameras FOR SELECT
  TO anon, authenticated
  USING (is_public = true OR (select auth.uid()) = user_id);

DROP POLICY IF EXISTS "cameras_insert_own" ON public.cameras;
CREATE POLICY "cameras_insert_own"
  ON public.cameras FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "cameras_update_own" ON public.cameras;
CREATE POLICY "cameras_update_own"
  ON public.cameras FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "cameras_delete_own" ON public.cameras;
CREATE POLICY "cameras_delete_own"
  ON public.cameras FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- cyber_events
DROP POLICY IF EXISTS "cyber_events_select_own_or_public" ON public.cyber_events;
CREATE POLICY "cyber_events_select_own_or_public"
  ON public.cyber_events FOR SELECT
  TO anon, authenticated
  USING (is_public = true OR (select auth.uid()) = user_id);

DROP POLICY IF EXISTS "cyber_events_insert_own" ON public.cyber_events;
CREATE POLICY "cyber_events_insert_own"
  ON public.cyber_events FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

-- feed_cache (lectura pública, escritura solo service_role desde Edge Functions)
DROP POLICY IF EXISTS "feed_cache_read_all" ON public.feed_cache;
CREATE POLICY "feed_cache_read_all"
  ON public.feed_cache FOR SELECT
  TO anon, authenticated
  USING (true);

-- =============================================================================
-- 8. Función PostGIS de Correlación Espacial (Físico + Digital en radio km)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.find_nearby_entities(
  p_lat double precision,
  p_lon double precision,
  p_radius_km double precision DEFAULT 150
)
RETURNS TABLE (
  entity_type text,
  entity_id uuid,
  name text,
  lat double precision,
  lon double precision,
  distance_km double precision,
  metadata jsonb
)
LANGUAGE sql
SECURITY INVOKER
STABLE
AS $$
  WITH origin AS (
    SELECT ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography AS pt
  )
  SELECT
    'asset'::text AS entity_type,
    a.id AS entity_id,
    a.label AS name,
    a.lat,
    a.lon,
    round((ST_Distance(a.location, origin.pt) / 1000.0)::numeric, 2)::double precision AS distance_km,
    jsonb_build_object(
      'ip', host(a.ip_address),
      'risk_level', a.risk_level,
      'open_ports', a.open_ports,
      'cves_count', coalesce(array_length(a.cves, 1), 0)
    ) AS metadata
  FROM public.monitored_assets a, origin
  WHERE ST_DWithin(a.location, origin.pt, p_radius_km * 1000.0)

  UNION ALL

  SELECT
    'camera'::text AS entity_type,
    c.id AS entity_id,
    c.name,
    c.lat,
    c.lon,
    round((ST_Distance(c.location, origin.pt) / 1000.0)::numeric, 2)::double precision AS distance_km,
    jsonb_build_object(
      'category', c.category,
      'stream_type', c.stream_type,
      'city', c.city
    ) AS metadata
  FROM public.cameras c, origin
  WHERE ST_DWithin(c.location, origin.pt, p_radius_km * 1000.0)

  ORDER BY distance_km ASC;
$$;

-- =============================================================================
-- 9. Habilitar Supabase Realtime (WebSockets en vivo para el globo 3D)
-- =============================================================================
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.cyber_events;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.monitored_assets;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.cameras;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- =============================================================================
-- 10. Semilla inicial de cámaras públicas verificadas (solo fuentes abiertas)
-- =============================================================================
INSERT INTO public.cameras (
  user_id, name, city, country, category, stream_type, stream_url,
  lat, lon, altitude_m, heading_deg, fov_deg, range_m, is_public
)
SELECT * FROM (
  VALUES
    (NULL::uuid, 'Buenos Aires Ciudad — Live 24/7', 'Buenos Aires', 'Argentina', 'traffic', 'youtube',
     'https://www.youtube.com/embed/xoyKM6BQceM?autoplay=1&mute=1',
     -34.6037, -58.3816, 48.0, 155.0, 65.0, 1200.0, true),
    (NULL::uuid, 'Bariloche & Patagonia — Live 24/7', 'San Carlos de Bariloche', 'Argentina', 'nature', 'youtube',
     'https://www.youtube.com/embed/8MhY4vTPzzk?autoplay=1&mute=1',
     -41.1335, -71.3103, 890.0, 25.0, 72.0, 2400.0, true),
    (NULL::uuid, 'NASA ISS — 4K Earth Live', 'Órbita LEO', 'Espacio', 'space', 'youtube',
     'https://www.youtube.com/embed/fO9e9jnhYK8?autoplay=1&mute=1',
     28.5729, -80.6490, 1500.0, 95.0, 82.0, 85000.0, true),
    (NULL::uuid, 'Times Square North 4K (EarthCam)', 'New York', 'USA', 'traffic', 'youtube',
     'https://www.youtube.com/embed/ZxCeWQ3Lcig?autoplay=1&mute=1',
     40.7580, -73.9855, 62.0, 195.0, 62.0, 950.0, true),
    (NULL::uuid, 'Shibuya Scramble Crossing Live', 'Tokyo', 'Japan', 'traffic', 'youtube',
     'https://www.youtube.com/embed/dfVK7ld38Ys?autoplay=1&mute=1',
     35.6595, 139.7004, 55.0, 310.0, 70.0, 850.0, true),
    (NULL::uuid, 'Gran Canal 4K — Venecia Live', 'Venecia', 'Italia', 'public', 'youtube',
     'https://www.youtube.com/embed/r8N6IsoIkTk?autoplay=1&mute=1',
     45.4380, 12.3359, 38.0, 225.0, 64.0, 900.0, true),
    (NULL::uuid, 'Abbey Road Crossing (EarthCam)', 'Londres', 'UK', 'traffic', 'youtube',
     'https://www.youtube.com/embed/zMCea32gpmg?autoplay=1&mute=1',
     51.5320, -0.1778, 32.0, 130.0, 60.0, 750.0, true)
) AS v(user_id, name, city, country, category, stream_type, stream_url, lat, lon, altitude_m, heading_deg, fov_deg, range_m, is_public)
WHERE NOT EXISTS (SELECT 1 FROM public.cameras WHERE is_public = true);
