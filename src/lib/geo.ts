import * as satellite from 'satellite.js';
import type { SatelliteEntity, SatelliteOrbitPoint } from '../types/geoeye';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const EARTH_RADIUS_KM = 6371.0088;

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Calcula un punto destino geodésico a partir de origen, azimut (grados) y distancia (metros).
 * Usado para proyectar el cono de visión 3D (Camera Frustum) real sobre el globo CesiumJS.
 */
export function destinationPoint(
  lat: number,
  lon: number,
  bearingDeg: number,
  distanceMeters: number,
): { lat: number; lon: number } {
  const δ = distanceMeters / (EARTH_RADIUS_KM * 1000);
  const θ = bearingDeg * DEG2RAD;
  const φ1 = lat * DEG2RAD;
  const λ1 = lon * DEG2RAD;

  const sinφ1 = Math.sin(φ1);
  const cosφ1 = Math.cos(φ1);
  const sinδ = Math.sin(δ);
  const cosδ = Math.cos(δ);

  const sinφ2 = sinφ1 * cosδ + cosφ1 * sinδ * Math.cos(θ);
  const φ2 = Math.asin(Math.max(-1, Math.min(1, sinφ2)));
  const y = Math.sin(θ) * sinδ * cosφ1;
  const x = cosδ - sinφ1 * sinφ2;
  const λ2 = λ1 + Math.atan2(y, x);

  return {
    lat: φ2 * RAD2DEG,
    lon: (((λ2 * RAD2DEG) + 540) % 360) - 180,
  };
}

/**
 * Construye los vértices de la cuña de visión en tierra para el cono 3D de cámara.
 */
export function buildCameraFrustumWedge(
  lat: number,
  lon: number,
  headingDeg: number,
  fovDeg: number,
  rangeM: number,
  arcSteps = 8,
): Array<{ lat: number; lon: number }> {
  const halfFov = fovDeg / 2;
  const pts: Array<{ lat: number; lon: number }> = [{ lat, lon }];
  for (let i = 0; i <= arcSteps; i++) {
    const angle = headingDeg - halfFov + (fovDeg * i) / arcSteps;
    pts.push(destinationPoint(lat, lon, angle, rangeM));
  }
  return pts;
}

/**
 * Genera puntos elevados de un arco balístico 3D entre origen y destino sobre el globo.
 */
export function buildBallisticArc(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  steps = 32,
): Array<{ lat: number; lon: number; height: number }> {
  const distKm = haversineKm(lat1, lon1, lat2, lon2);
  const peakMeters = Math.min(2_600_000, Math.max(120_000, distKm * 220));
  const result: Array<{ lat: number; lon: number; height: number }> = [];

  // Manejar cruce de antimeridiano limpiamente
  let dLon = lon2 - lon1;
  if (dLon > 180) dLon -= 360;
  if (dLon < -180) dLon += 360;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const lat = lat1 + (lat2 - lat1) * t;
    let lon = lon1 + dLon * t;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    const height = Math.sin(Math.PI * t) * peakMeters;
    result.push({ lat, lon, height });
  }
  return result;
}

const FEATURED_SAT_PATTERNS = ['ISS', 'ZARYA', 'TIANHE', 'CSS', 'HUBBLE', 'HST', 'SAOCOM', 'NOAA 20'];

export interface ParsedTle {
  name: string;
  noradId: string;
  line1: string;
  line2: string;
  featured: boolean;
}

export function parseTleText(tleText: string, maxCount = 26): ParsedTle[] {
  const lines = tleText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: ParsedTle[] = [];
  const seen = new Set<string>();

  for (let i = 0; i + 2 < lines.length; i++) {
    if (lines[i + 1].startsWith('1 ') && lines[i + 2].startsWith('2 ')) {
      const name = lines[i];
      const line1 = lines[i + 1];
      const line2 = lines[i + 2];
      const noradId = line1.slice(2, 7).trim();
      if (!seen.has(noradId)) {
        seen.add(noradId);
        const upper = name.toUpperCase();
        const featured = FEATURED_SAT_PATTERNS.some((p) => upper.includes(p));
        items.push({ name, noradId, line1, line2, featured });
      }
      i += 2;
      if (items.length >= maxCount) break;
    }
  }
  return items;
}

export function propagateSatelliteAt(tle: ParsedTle, date: Date, includeOrbit = false): SatelliteEntity | null {
  try {
    const satrec = satellite.twoline2satrec(tle.line1, tle.line2);
    const pv = satellite.propagate(satrec, date);
    if (!pv || !pv.position || typeof pv.position === 'boolean') return null;
    const gmst = satellite.gstime(date);
    const gd = satellite.eciToGeodetic(pv.position, gmst);
    const lat = satellite.degreesLat(gd.latitude);
    const lon = satellite.degreesLong(gd.longitude);
    const altKm = gd.height;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(altKm)) return null;

    let velocityKmS = 7.66;
    if (pv.velocity && typeof pv.velocity !== 'boolean') {
      const { x, y, z } = pv.velocity;
      velocityKmS = Math.sqrt(x * x + y * y + z * z);
    }

    let orbitPath: SatelliteOrbitPoint[] | undefined;
    if (includeOrbit) {
      orbitPath = [];
      // 92 minutos de traza orbital en pasos de 2 min
      for (let m = -24; m <= 68; m += 2) {
        const dt = new Date(date.getTime() + m * 60_000);
        const opv = satellite.propagate(satrec, dt);
        if (!opv || !opv.position || typeof opv.position === 'boolean') continue;
        const ogmst = satellite.gstime(dt);
        const ogd = satellite.eciToGeodetic(opv.position, ogmst);
        const olat = satellite.degreesLat(ogd.latitude);
        const olon = satellite.degreesLong(ogd.longitude);
        if (Number.isFinite(olat) && Number.isFinite(olon) && Number.isFinite(ogd.height)) {
          orbitPath.push({ lat: olat, lon: olon, altKm: ogd.height });
        }
      }
    }

    return {
      id: `sat-${tle.noradId}`,
      name: tle.name,
      noradId: tle.noradId,
      line1: tle.line1,
      line2: tle.line2,
      lat,
      lon,
      altKm,
      velocityKmS,
      featured: tle.featured,
      orbitPath,
    };
  } catch {
    return null;
  }
}
