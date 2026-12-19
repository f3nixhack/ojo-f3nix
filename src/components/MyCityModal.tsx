import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Calendar,
  Clock,
  CloudRain,
  Compass,
  Droplets,
  LocateFixed,
  MapPin,
  Plane,
  Satellite,
  Search,
  Share2,
  Shield,
  Star,
  Sun,
  Sunrise,
  Sunset,
  Wind,
  X,
} from 'lucide-react';
import type {
  EarthquakeEvent,
  FavoriteCity,
  IssPassPrediction,
  MyLocationInfo,
  PlaceSearchResult,
  WeatherStation,
} from '../types/geoeye';
import { searchWorldPlaces } from '../lib/api';

interface MyCityModalProps {
  isOpen: boolean;
  onClose: () => void;
  loading: boolean;
  location: MyLocationInfo | null;
  weather: WeatherStation | null;
  issPasses: IssPassPrediction[];
  nearestQuake: { eq: EarthquakeEvent; distKm: number } | null;
  nearbyFlightsCount: number;
  favoriteCities: FavoriteCity[];
  onSelectCity: (city: { city: string; country: string; lat: number; lon: number }) => void;
  onResetMyLocation: () => void;
  onToggleFavoriteCity: (city: { city: string; country: string; lat: number; lon: number }) => void;
  onFlyWithRadar: (lat: number, lon: number, city: string) => void;
  onAuditMyIp: () => void;
  onShareCity: () => void;
}

function getUvBadgeClass(uv: number | null | undefined): string {
  if (typeof uv !== 'number') return 'bg-slate-800 text-slate-300 border-slate-700';
  if (uv < 3) return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40';
  if (uv < 6) return 'bg-amber-500/20 text-amber-200 border-amber-400/45';
  if (uv < 8) return 'bg-orange-500/20 text-orange-200 border-orange-400/45';
  return 'bg-rose-500/25 text-rose-200 border-rose-400/50';
}

function formatCityLocalTime(utcOffsetSeconds: number | null | undefined): string | null {
  if (typeof utcOffsetSeconds !== 'number') return null;
  const d = new Date(Date.now() + utcOffsetSeconds * 1000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function MyCityModal({
  isOpen,
  onClose,
  loading,
  location,
  weather,
  issPasses,
  nearestQuake,
  nearbyFlightsCount,
  favoriteCities,
  onSelectCity,
  onResetMyLocation,
  onToggleFavoriteCity,
  onFlyWithRadar,
  onAuditMyIp,
  onShareCity,
}: MyCityModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setResults([]);
      setDropdownOpen(false);
      setExpandedDay(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      setSearching(true);
      try {
        const list = await searchWorldPlaces(trimmed);
        setResults(list);
        setDropdownOpen(true);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 280);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query, isOpen]);

  const daily = weather?.dailyForecast ?? [];
  const weekRange = useMemo(() => {
    if (daily.length === 0) return { min: 0, max: 30 };
    let min = Infinity;
    let max = -Infinity;
    for (const d of daily) {
      if (d.tempMinC < min) min = d.tempMinC;
      if (d.tempMaxC > max) max = d.tempMaxC;
    }
    return { min, max: Math.max(max, min + 1) };
  }, [daily]);

  if (!isOpen) return null;

  const nextPass = issPasses[0] ?? null;
  const cityLocalClock = formatCityLocalTime(weather?.utcOffsetSeconds);
  const isCurrentFavorite = Boolean(
    location &&
      favoriteCities.some(
        (f) => Math.abs(f.lat - location.lat) < 0.08 && Math.abs(f.lon - location.lon) < 0.08,
      ),
  );

  function handlePickPlace(place: PlaceSearchResult) {
    const cityLabel = place.city || place.name.split(',')[0].trim();
    const countryLabel = place.country || place.name.split(',').slice(-1)[0]?.trim() || 'Mundo';
    setQuery('');
    setResults([]);
    setDropdownOpen(false);
    setExpandedDay(null);
    onSelectCity({ city: cityLabel, country: countryLabel, lat: place.lat, lon: place.lon });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4">
      <div className="w-full max-w-xl max-h-[90vh] rounded-2xl border border-cyan-500/40 bg-[#070d1b]/98 shadow-2xl overflow-hidden flex flex-col text-xs">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-800 bg-slate-950/90 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-bold text-white truncate">
                  {loading ? 'Consultando pronóstico...' : location?.city || 'Mi Ciudad · Clima 7 Días'}
                </h2>
                {location && !loading && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleFavoriteCity({
                        city: location.city,
                        country: location.country,
                        lat: location.lat,
                        lon: location.lon,
                      })
                    }
                    className={`p-1 rounded-md border transition cursor-pointer shrink-0 ${
                      isCurrentFavorite
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-amber-300'
                    }`}
                    title={isCurrentFavorite ? 'Quitar de ciudades favoritas' : 'Guardar en ciudades favoritas'}
                  >
                    <Star className={`w-3.5 h-3.5 ${isCurrentFavorite ? 'fill-amber-300' : ''}`} />
                  </button>
                )}
              </div>
              <p className="text-[10.5px] text-slate-400 truncate">
                {location
                  ? `${location.country} · ${location.lat.toFixed(2)}°, ${location.lon.toFixed(2)}°${cityLocalClock ? ` · Hora local ${cityLocalClock}` : ''}`
                  : 'Clima actual, 24 hs y pronóstico extendido 7 días en cualquier ciudad'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Buscador instantáneo de cualquier ciudad + Favoritos */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-800/80 bg-slate-950/55 space-y-2">
          <div className="relative flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => {
                  if (results.length > 0) setDropdownOpen(true);
                }}
                placeholder="Buscar ciudad (ej: Córdoba, Bariloche, Madrid, Miami, Tokio...)"
                className="w-full bg-slate-900/95 border border-slate-700 focus:border-cyan-400 rounded-xl pl-8 pr-7 py-2 text-[11.5px] text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setResults([]);
                    setDropdownOpen(false);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onResetMyLocation}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 font-semibold text-[11px] cursor-pointer shrink-0"
              title="Volver a mi ubicación actual"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mi ubicación</span>
            </button>

            {/* Dropdown autocompletado */}
            {dropdownOpen && (searching || results.length > 0) && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl border border-cyan-500/40 bg-[#071124] shadow-2xl overflow-hidden max-h-56 overflow-y-auto">
                {searching && (
                  <div className="px-3 py-2 text-[11px] text-cyan-300">Buscando ciudades...</div>
                )}
                {!searching &&
                  results.map((r, idx) => (
                    <button
                      key={`${r.lat}-${r.lon}-${idx}`}
                      type="button"
                      onClick={() => handlePickPlace(r)}
                      className="w-full text-left px-3 py-2 hover:bg-cyan-500/15 border-b border-slate-800/70 last:border-b-0 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-semibold text-white truncate">
                          {r.city || r.name.split(',')[0]}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">{r.name}</div>
                      </div>
                      <span className="font-mono text-[9.5px] text-cyan-300 shrink-0">
                        {r.lat.toFixed(1)}°, {r.lon.toFixed(1)}°
                      </span>
                    </button>
                  ))}
              </div>
            )}
          </div>

          {/* Chips de Ciudades Favoritas */}
          {favoriteCities.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <Star className="w-3 h-3 text-amber-400 shrink-0" />
              {favoriteCities.map((fav) => {
                const active =
                  location &&
                  Math.abs(fav.lat - location.lat) < 0.08 &&
                  Math.abs(fav.lon - location.lon) < 0.08;
                return (
                  <button
                    key={fav.id}
                    type="button"
                    onClick={() => onSelectCity(fav)}
                    className={`px-2 py-1 rounded-lg border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      active
                        ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100 font-semibold'
                        : 'bg-slate-900/90 border-slate-700/80 text-slate-300 hover:border-cyan-400/45 hover:text-white'
                    }`}
                  >
                    {fav.city}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Cuerpo scrollable */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5">
          {loading ? (
            <div className="py-12 text-center text-cyan-300 space-y-1.5">
              <div className="text-2xl animate-pulse">🌤️</div>
              <div className="font-semibold">Cargando clima actual, 24 hs y pronóstico de 7 días...</div>
            </div>
          ) : (
            <>
              {/* 1. Clima Actual + UV + AQI + Sol */}
              {weather && (
                <div className="p-3.5 rounded-xl bg-slate-900/85 border border-slate-800 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-3xl leading-none">{weather.emoji}</span>
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl font-extrabold text-white">{weather.tempC.toFixed(1)}°C</span>
                          <span className="text-[11px] text-slate-400">ST {weather.feelsLikeC.toFixed(1)}°C</span>
                        </div>
                        <div className="text-xs font-semibold text-sky-300">{weather.conditionEs}</div>
                      </div>
                    </div>

                    <div className="text-right space-y-1">
                      {cityLocalClock && (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950 border border-slate-700 font-mono text-[10.5px] text-amber-200">
                          <Clock className="w-3 h-3 text-amber-300" />
                          {cityLocalClock}
                        </div>
                      )}
                      {typeof weather.uvIndex === 'number' && (
                        <div>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold ${getUvBadgeClass(
                              weather.uvIndex,
                            )}`}
                          >
                            <Sun className="w-3 h-3" />
                            UV {weather.uvIndex} · {weather.uvLabelEs || ''}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Mini métricas actuales */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px]">
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800/90 flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <div>
                        <div className="text-[9.5px] text-slate-400">Humedad</div>
                        <div className="font-mono font-bold text-white">{weather.humidity}%</div>
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800/90 flex items-center gap-1.5">
                      <Wind className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[9.5px] text-slate-400">Viento</div>
                        <div className="font-mono font-bold text-white truncate">
                          {weather.windKmh} {weather.windDir}
                          {typeof weather.windGustKmh === 'number' && weather.windGustKmh > weather.windKmh + 5
                            ? ` (ráf ${weather.windGustKmh})`
                            : ' km/h'}
                        </div>
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800/90 flex items-center gap-1.5">
                      <Sunrise className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <div>
                        <div className="text-[9.5px] text-slate-400">Sol</div>
                        <div className="font-mono font-bold text-white">
                          {weather.sunrise || '--:--'} / {weather.sunset || '--:--'}
                        </div>
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800/90 flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[9.5px] text-slate-400">
                          {weather.marine && weather.marine.waveHeightM !== null ? 'Mar / Olas' : 'Aire (AQI)'}
                        </div>
                        <div className="font-mono font-bold text-emerald-300 truncate">
                          {weather.marine && weather.marine.waveHeightM !== null
                            ? `🌊 ${weather.marine.waveHeightM} m`
                            : typeof weather.aqi === 'number'
                              ? `${weather.aqiLabelEs || weather.aqi}`
                              : `${weather.pressureHpa} hPa`}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Alerta destacada de lluvia próximas 24 hs */}
                  {weather.rainAlertEs && (
                    <div className="px-2.5 py-2 rounded-lg bg-sky-500/15 border border-sky-400/35 text-sky-100 text-[11px] font-medium flex items-center gap-1.5">
                      <CloudRain className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      {weather.rainAlertEs}
                    </div>
                  )}

                  {/* 2. Tira Horaria Deslizable (Próximas 24 hs) */}
                  {weather.hourlyForecast && weather.hourlyForecast.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Próximas 24 horas (deslizá →)
                      </div>
                      <div className="flex gap-1.5 overflow-x-auto pb-1 font-mono text-[10px]">
                        {weather.hourlyForecast.map((h, i) => (
                          <div
                            key={`${h.hour}-${i}`}
                            className={`shrink-0 w-[52px] p-1.5 rounded-lg border text-center ${
                              h.rainProb >= 40
                                ? 'bg-sky-950/70 border-sky-500/45'
                                : 'bg-slate-950/90 border-slate-800'
                            }`}
                          >
                            <div className="text-slate-400 text-[9.5px]">{h.hour}</div>
                            <div className="my-0.5 text-sm">{h.emoji}</div>
                            <div className="text-white font-bold">{h.tempC}°</div>
                            <div className={`text-[9px] ${h.rainProb >= 40 ? 'text-sky-300 font-bold' : 'text-slate-500'}`}>
                              {h.rainProb}%
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 3. Pronóstico Extendido 7 Días */}
              {daily.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-900/85 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                      <Calendar className="w-3.5 h-3.5" />
                      Pronóstico Extendido · 7 Días
                    </div>
                    <span className="text-[10px] text-slate-400">Tocá un día para más detalle</span>
                  </div>

                  <div className="space-y-1.5">
                    {daily.map((day) => {
                      const leftPct = Math.max(
                        0,
                        Math.min(100, ((day.tempMinC - weekRange.min) / (weekRange.max - weekRange.min)) * 100),
                      );
                      const widthPct = Math.max(
                        12,
                        Math.min(100 - leftPct, ((day.tempMaxC - day.tempMinC) / (weekRange.max - weekRange.min)) * 100),
                      );
                      const isExpanded = expandedDay === day.date;
                      return (
                        <div
                          key={day.date}
                          className="rounded-xl bg-slate-950/85 border border-slate-800/90 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedDay(isExpanded ? null : day.date)}
                            className="w-full px-2.5 py-2 flex items-center justify-between gap-2 hover:bg-slate-900/90 transition cursor-pointer text-left"
                          >
                            <div className="w-16 shrink-0 font-semibold text-slate-100 text-[11px]">
                              {day.dayLabelEs}
                            </div>
                            <div className="flex items-center gap-1.5 w-14 shrink-0">
                              <span className="text-base leading-none">{day.emoji}</span>
                              <span
                                className={`font-mono text-[10px] ${
                                  day.rainProbMax >= 40 ? 'text-sky-300 font-bold' : 'text-slate-500'
                                }`}
                              >
                                {day.rainProbMax}%
                              </span>
                            </div>

                            {/* Barra visual Mín → Máx */}
                            <div className="flex-1 flex items-center gap-1.5 min-w-0">
                              <span className="font-mono text-[10.5px] text-sky-300 w-7 text-right shrink-0">
                                {day.tempMinC}°
                              </span>
                              <div className="relative flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                <div
                                  className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-400 via-emerald-300 to-orange-400"
                                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                                />
                              </div>
                              <span className="font-mono text-[10.5px] font-bold text-amber-200 w-7 shrink-0">
                                {day.tempMaxC}°
                              </span>
                            </div>
                          </button>

                          {isExpanded && (
                            <div className="px-3 pb-2.5 pt-1 border-t border-slate-800/80 bg-slate-900/50 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] text-slate-300">
                              <div>
                                <span className="text-slate-400 block">Estado</span>
                                <strong className="text-white">{day.conditionEs}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400 block">Lluvia estimada</span>
                                <strong className="font-mono text-sky-300">
                                  {day.rainProbMax}% ({day.precipitationMm} mm)
                                </strong>
                              </div>
                              <div>
                                <span className="text-slate-400 block">Viento máx / UV</span>
                                <strong className="font-mono text-cyan-200">
                                  {day.windMaxKmh} km/h · UV {day.uvMax ?? '--'}
                                </strong>
                              </div>
                              <div>
                                <span className="text-slate-400 block">Amanecer / Ocaso</span>
                                <strong className="font-mono text-amber-200 inline-flex items-center gap-1">
                                  <Sunset className="w-3 h-3" />
                                  {day.sunrise || '--'} · {day.sunset || '--'}
                                </strong>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 4. ISS + Actividad cercana */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
                  <div className="inline-flex items-center gap-1.5 font-bold text-amber-300 text-[11px]">
                    <Satellite className="w-3.5 h-3.5" />
                    Próximo paso de la ISS
                  </div>
                  {nextPass ? (
                    <>
                      <div className="font-mono text-xs text-white font-bold">
                        {new Date(nextPass.startTime).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })}{' '}
                        {new Date(nextPass.startTime).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Máx {nextPass.maxElevationDeg}° · {nextPass.directionEs} ({nextPass.durationMin} min)
                      </div>
                    </>
                  ) : (
                    <div className="text-[10px] text-slate-400">Calculando órbita satelital...</div>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
                  <div className="inline-flex items-center gap-1.5 font-bold text-sky-300 text-[11px]">
                    <Plane className="w-3.5 h-3.5" />
                    Cielo y Sismos Cercanos
                  </div>
                  <div className="font-mono text-xs text-white font-bold">
                    {nearbyFlightsCount} vuelos ADS-B en radar
                  </div>
                  <div className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                    <Activity className="w-3 h-3 text-orange-400 shrink-0" />
                    {nearestQuake
                      ? `Sismo M${nearestQuake.eq.magnitude.toFixed(1)} a ${Math.round(nearestQuake.distKm)} km`
                      : 'Sin sismos M2.5+ cercanos hoy'}
                  </div>
                </div>
              </div>

              {/* 5. Botones de acción (Volar + Radar, Auditar Mi IP, Compartir) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5">
                {location && (
                  <button
                    type="button"
                    onClick={() => {
                      onFlyWithRadar(location.lat, location.lon, location.city);
                      onClose();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-200 font-bold cursor-pointer"
                  >
                    <CloudRain className="w-3.5 h-3.5" />
                    Volar 3D + Radar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onAuditMyIp();
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 font-semibold cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  Auditar Mi IP
                </button>
                <button
                  type="button"
                  onClick={onShareCity}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Compartir
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
