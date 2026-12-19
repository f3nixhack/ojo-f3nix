import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { CameraFeed, CorrelationMatch, CyberEvent, MonitoredAsset } from '../types/geoeye';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export function getEdgeFunctionsBaseUrl(): string | null {
  const custom = (import.meta.env.VITE_EDGE_FUNCTIONS_URL as string | undefined)?.trim();
  if (custom) return custom.replace(/\/$/, '');
  if (!supabaseUrl) return null;
  return `${supabaseUrl.replace(/\/$/, '')}/functions/v1`;
}

export async function getCurrentUser(): Promise<User | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export async function signInWithGoogle(): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase no está configurado en .env.local' };
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  });
  return { error: error ? error.message : null };
}

export async function signInWithMagicLink(email: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase no está configurado en .env.local' };
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin },
  });
  return { error: error ? error.message : null };
}

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function fetchSupabaseAssets(): Promise<MonitoredAsset[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('monitored_assets')
    .select('*')
    .order('last_scanned_at', { ascending: false });
  if (error || !data) return null;
  return data.map((row) => ({
    id: row.id,
    label: row.label,
    target: row.target,
    ip_address: String(row.ip_address),
    asset_type: row.asset_type,
    lat: row.lat,
    lon: row.lon,
    city: row.city ?? 'Desconocida',
    country_code: row.country_code ?? '??',
    org: row.org ?? 'ASN',
    asn: row.asn ?? null,
    open_ports: row.open_ports ?? [],
    cves: row.cves ?? [],
    cpes: row.cpes ?? [],
    tags: row.tags ?? [],
    hostnames: row.hostnames ?? [],
    ssl_expires_at: row.ssl_expires_at ?? null,
    ssl_issuer: row.ssl_issuer ?? null,
    risk_level: row.risk_level ?? 'low',
    last_scanned_at: row.last_scanned_at,
    is_public: row.is_public,
  }));
}

export async function saveAssetToSupabase(asset: MonitoredAsset, userId: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('monitored_assets').insert({
    user_id: userId,
    label: asset.label,
    target: asset.target,
    ip_address: asset.ip_address,
    asset_type: asset.asset_type,
    country_code: asset.country_code,
    city: asset.city,
    org: asset.org,
    asn: asset.asn,
    lat: asset.lat,
    lon: asset.lon,
    open_ports: asset.open_ports,
    cves: asset.cves,
    cpes: asset.cpes,
    tags: asset.tags,
    hostnames: asset.hostnames,
    ssl_expires_at: asset.ssl_expires_at,
    ssl_issuer: asset.ssl_issuer,
    risk_level: asset.risk_level,
    is_public: false,
    last_scanned_at: asset.last_scanned_at,
  });
  return !error;
}

export async function fetchSupabaseCameras(): Promise<CameraFeed[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('cameras').select('*').order('created_at', { ascending: false });
  if (error || !data) return null;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    city: row.city ?? '',
    country: row.country ?? '',
    category: row.category,
    stream_type: row.stream_type,
    stream_url: row.stream_url,
    lat: row.lat,
    lon: row.lon,
    altitude_m: row.altitude_m ?? 35,
    heading_deg: row.heading_deg ?? 0,
    fov_deg: row.fov_deg ?? 65,
    range_m: row.range_m ?? 900,
    is_public: row.is_public,
    ai_enabled: row.ai_enabled,
  }));
}

export async function saveCameraToSupabase(cam: CameraFeed, userId: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('cameras').insert({
    user_id: userId,
    name: cam.name,
    city: cam.city,
    country: cam.country,
    category: cam.category,
    stream_type: cam.stream_type,
    stream_url: cam.stream_url,
    lat: cam.lat,
    lon: cam.lon,
    altitude_m: cam.altitude_m,
    heading_deg: cam.heading_deg,
    fov_deg: cam.fov_deg,
    range_m: cam.range_m,
    is_public: false,
    ai_enabled: Boolean(cam.ai_enabled),
  });
  return !error;
}

export async function queryPostgisNearby(
  lat: number,
  lon: number,
  radiusKm: number,
): Promise<CorrelationMatch[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('find_nearby_entities', {
    p_lat: lat,
    p_lon: lon,
    p_radius_km: radiusKm,
  });
  if (error || !Array.isArray(data)) return null;
  return data.map((row: Record<string, unknown>) => ({
    entityKind: row.entity_type === 'camera' ? 'camera' : 'asset',
    id: String(row.entity_id),
    name: String(row.name),
    distanceKm: Number(row.distance_km ?? 0),
    lat: Number(row.lat),
    lon: Number(row.lon),
    detail:
      row.entity_type === 'camera'
        ? `Cámara PostGIS (${String((row.metadata as Record<string, unknown>)?.stream_type ?? 'stream')})`
        : `Activo PostGIS · Riesgo ${String((row.metadata as Record<string, unknown>)?.risk_level ?? 'low')}`,
  }));
}

export function subscribeRealtimeCyberEvents(onNewEvent: (ev: CyberEvent) => void): () => void {
  if (!supabase) return () => {};
  const channel = supabase
    .channel('geoeye-cyber-events')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'cyber_events' },
      (payload) => {
        const r = payload.new as Record<string, unknown>;
        onNewEvent({
          id: String(r.id),
          source_ip: String(r.source_ip),
          source_lat: Number(r.source_lat),
          source_lon: Number(r.source_lon),
          source_country: String(r.source_country ?? '??'),
          target_lat: Number(r.target_lat),
          target_lon: Number(r.target_lon),
          event_type: (r.event_type as CyberEvent['event_type']) ?? 'ssh_bruteforce',
          severity: (r.severity as CyberEvent['severity']) ?? 'high',
          dest_port: Number(r.dest_port ?? 22),
          protocol: String(r.protocol ?? 'TCP'),
          payload_summary: String(r.payload_summary ?? 'Evento Realtime Honeypot'),
          created_at: String(r.created_at ?? new Date().toISOString()),
          live_feed: true,
        });
      },
    )
    .subscribe();

  return () => {
    supabase?.removeChannel(channel);
  };
}
