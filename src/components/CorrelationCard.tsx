import { Crosshair, Radar, X } from 'lucide-react';
import type { CorrelationContext } from '../types/geoeye';

interface CorrelationCardProps {
  correlation: CorrelationContext | null;
  onChangeRadius: (radiusKm: number) => void;
  onClear: () => void;
  onFlyTo: (lat: number, lon: number, height?: number) => void;
}

export function CorrelationCard({ correlation, onChangeRadius, onClear, onFlyTo }: CorrelationCardProps) {
  if (!correlation) return null;

  return (
    <div className="w-[340px] max-w-[calc(100vw-24px)] rounded-2xl border border-cyan-400/45 bg-[#060d1c]/92 backdrop-blur-md shadow-2xl overflow-hidden text-xs">
      <div className="px-3.5 py-2 border-b border-slate-800 flex items-center justify-between bg-cyan-950/35">
        <div className="flex items-center gap-2 min-w-0">
          <Radar className="w-4 h-4 text-cyan-400 animate-spin shrink-0" style={{ animationDuration: '6s' }} />
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-bold text-cyan-300 uppercase tracking-wider truncate">
              CORRELACIÓN FÍSICO + DIGITAL
            </div>
            <div className="text-[11px] text-slate-300 truncate">{correlation.originName}</div>
          </div>
        </div>
        <button onClick={onClear} className="p-1 rounded text-slate-400 hover:text-white cursor-pointer">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[10px] font-mono text-slate-400">
            RADIO: <strong className="text-cyan-300">{correlation.radiusKm} km</strong>
          </span>
          <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[9px] text-emerald-300 uppercase">
            {correlation.source === 'postgis' ? 'PostGIS ST_DWithin' : 'Motor Geodésico'}
          </span>
        </div>

        <input
          type="range"
          min={50}
          max={800}
          step={25}
          value={correlation.radiusKm}
          onChange={(e) => onChangeRadius(Number(e.target.value))}
          className="w-full accent-cyan-400 cursor-pointer"
        />

        {correlation.matches.length === 0 ? (
          <div className="text-[11px] text-slate-400 py-2 text-center">
            Sin activos, cámaras o alertas dentro de {correlation.radiusKm} km. Probá ampliar el radio.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {correlation.matches.map((m) => (
              <button
                key={`${m.entityKind}-${m.id}`}
                onClick={() => onFlyTo(m.lat, m.lon, 180_000)}
                className="w-full text-left p-2 rounded-lg bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-100 truncate">{m.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">{m.detail}</div>
                </div>
                <div className="flex items-center gap-1 font-mono text-[10px] text-cyan-300 shrink-0">
                  {m.distanceKm.toFixed(0)} km
                  <Crosshair className="w-3 h-3" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
