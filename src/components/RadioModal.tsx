import { useEffect, useState } from 'react';
import { Play, Radio, Search, Square, Volume2, X } from 'lucide-react';
import type { RadioStation } from '../types/geoeye';
import { fetchWorldRadios } from '../lib/api';

interface RadioModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeStation: RadioStation | null;
  isPlaying: boolean;
  volume: number;
  onSelectStation: (station: RadioStation) => void;
  onStop: () => void;
  onVolumeChange: (v: number) => void;
}

const COUNTRIES = [
  { code: 'AR', label: 'Argentina' },
  { code: 'ES', label: 'España' },
  { code: 'MX', label: 'México' },
  { code: 'CO', label: 'Colombia' },
  { code: 'CL', label: 'Chile' },
  { code: 'UY', label: 'Uruguay' },
  { code: 'US', label: 'EE. UU.' },
  { code: 'GB', label: 'Reino Unido' },
  { code: 'JP', label: 'Japón' },
];

export function RadioModal({
  isOpen,
  onClose,
  activeStation,
  isPlaying,
  volume,
  onSelectStation,
  onStop,
  onVolumeChange,
}: RadioModalProps) {
  const [country, setCountry] = useState('AR');
  const [query, setQuery] = useState('');
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    fetchWorldRadios(country).then((list) => {
      if (!active) return;
      setStations(list);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [isOpen, country]);

  const filteredStations = query.trim()
    ? stations.filter((st) => {
        const q = query.trim().toLowerCase();
        return (
          st.name.toLowerCase().includes(q) ||
          st.tags.toLowerCase().includes(q) ||
          st.country.toLowerCase().includes(q)
        );
      })
    : stations;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl max-h-[85vh] rounded-2xl border border-cyan-500/35 bg-[#070d1b]/95 shadow-2xl overflow-hidden flex flex-col text-xs">
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950/75 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Radio className="w-4 h-4 text-cyan-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">RADIOS EN VIVO DEL MUNDO (AUDIO REAL · $0)</h2>
              <p className="text-[11px] text-slate-400">
                Emisoras en directo vía Radio Browser · Seguí escuchando mientras navegás el globo 3D
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Player Bar */}
        {activeStation && (
          <div className="px-4 py-2.5 bg-cyan-950/40 border-b border-cyan-500/30 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                <span className="font-semibold text-cyan-100 truncate">{activeStation.name}</span>
              </div>
              <div className="text-[10px] text-slate-400 font-mono">
                {activeStation.country} · {activeStation.language || 'En vivo'}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Volume2 className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="w-20 accent-cyan-400"
              />
              <button
                onClick={onStop}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-200 hover:bg-rose-500/30 font-semibold cursor-pointer"
              >
                <Square className="w-3 h-3" />
                Detener
              </button>
            </div>
          </div>
        )}

        {/* Country selector + Search */}
        <div className="p-3.5 border-b border-slate-800 space-y-2.5 bg-slate-900/50">
          <div className="flex flex-wrap gap-1.5">
            {COUNTRIES.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => {
                  setCountry(c.code);
                  setQuery('');
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                  country === c.code
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar emisora (ej. Mitre, Rock, Noticias, Pop)..."
              className="w-full bg-transparent text-slate-100 placeholder:text-slate-500 focus:outline-none text-[11px]"
            />
          </div>
        </div>

        {/* Station List */}
        <div className="p-3.5 overflow-y-auto space-y-1.5">
          {loading ? (
            <div className="text-center py-8 text-slate-400">Buscando emisoras en vivo...</div>
          ) : filteredStations.length === 0 ? (
            <div className="text-center py-8 text-slate-400">
              Sin emisoras encontradas. Probá otro país o borrá el filtro.
            </div>
          ) : (
            filteredStations.map((st) => {
              const isSelected = activeStation?.id === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectStation(st)}
                  className={`w-full text-left px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-500/20 border-cyan-400/60 text-white'
                      : 'bg-slate-900/80 border-slate-800 hover:border-slate-600 text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{st.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {st.country}
                      {st.tags ? ` · ${st.tags.split(',').slice(0, 3).join(', ')}` : ''}
                      {st.language ? ` · ${st.language}` : ''}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-cyan-300 font-semibold shrink-0 text-[10px]">
                    <Play className="w-3 h-3" />
                    {isSelected && isPlaying ? 'Sonando' : 'Escuchar'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
