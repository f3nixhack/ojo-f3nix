import { Activity, CloudRain, MapPin, Plane, Satellite, Share2, Shield, X } from 'lucide-react';
import type { EarthquakeEvent, IssPassPrediction, MyLocationInfo, WeatherStation } from '../types/geoeye';

interface MyCityModalProps {
  isOpen: boolean;
  onClose: () => void;
  loading: boolean;
  location: MyLocationInfo | null;
  weather: WeatherStation | null;
  issPasses: IssPassPrediction[];
  nearestQuake: { eq: EarthquakeEvent; distKm: number } | null;
  nearbyFlightsCount: number;
  onAuditMyIp: () => void;
  onShareCity: () => void;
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
  onAuditMyIp,
  onShareCity,
}: MyCityModalProps) {
  if (!isOpen) return null;

  const nextPass = issPasses[0] ?? null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg max-h-[88vh] rounded-2xl border border-cyan-500/40 bg-[#070d1b]/96 shadow-2xl overflow-hidden flex flex-col text-xs">
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                {loading ? 'Ubicando tu ciudad...' : `MI CIUDAD · ${location?.city || 'Ubicación actual'}`}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {location ? `${location.country} · ${location.lat.toFixed(3)}°, ${location.lon.toFixed(3)}°` : 'Resumen en vivo personalizado'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3.5">
          {loading ? (
            <div className="py-10 text-center text-cyan-300">Cargando clima, lluvia 12 hs, ISS y radar de tu zona...</div>
          ) : (
            <>
              {/* Clima + Alerta de lluvia próximas 12h */}
              {weather && (
                <div className="p-3.5 rounded-xl bg-slate-900/85 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">{weather.emoji}</span>
                      <div>
                        <div className="text-base font-bold text-white">{weather.tempC.toFixed(1)}°C</div>
                        <div className="text-[11px] text-sky-300">
                          {weather.conditionEs} · ST {weather.feelsLikeC.toFixed(1)}°C · Hum {weather.humidity}%
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono text-[10px] text-slate-300">
                      <div>Viento {weather.windKmh} km/h {weather.windDir}</div>
                      {typeof weather.aqi === 'number' && (
                        <div className="text-emerald-300">Aire {weather.aqiLabelEs || `AQI ${weather.aqi}`}</div>
                      )}
                      {weather.marine && weather.marine.waveHeightM !== null && (
                        <div className="text-cyan-300">🌊 Olas {weather.marine.waveHeightM} m</div>
                      )}
                    </div>
                  </div>

                  {weather.rainAlertEs && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-400/35 text-sky-200 text-[11px] font-medium flex items-center gap-1.5">
                      <CloudRain className="w-3.5 h-3.5 shrink-0" />
                      {weather.rainAlertEs}
                    </div>
                  )}

                  {weather.hourlyForecast && weather.hourlyForecast.length > 0 && (
                    <div className="grid grid-cols-6 gap-1 pt-1 text-center font-mono text-[10px]">
                      {weather.hourlyForecast.filter((_, i) => i % 2 === 0).slice(0, 6).map((h) => (
                        <div key={h.hour} className="p-1.5 rounded-lg bg-slate-950/90 border border-slate-800">
                          <div className="text-slate-400">{h.hour}</div>
                          <div className="my-0.5 text-sm">{h.emoji}</div>
                          <div className="text-white font-bold">{h.tempC}°</div>
                          <div className="text-[9px] text-sky-300">{h.rainProb}%</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Grid rápido: ISS + Vuelos + Sismo más cercano */}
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
                    Cielo y Actividad Cercana
                  </div>
                  <div className="font-mono text-xs text-white font-bold">
                    {nearbyFlightsCount} vuelos ADS-B en tu radar
                  </div>
                  <div className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                    <Activity className="w-3 h-3 text-orange-400 shrink-0" />
                    {nearestQuake
                      ? `Sismo M${nearestQuake.eq.magnitude.toFixed(1)} a ${Math.round(nearestQuake.distKm)} km`
                      : 'Sin sismos M2.5+ cercanos hoy'}
                  </div>
                </div>
              </div>

              {/* Acciones */}
              <div className="grid grid-cols-2 gap-2 pt-1">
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
                  Compartir Mi Ciudad
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
