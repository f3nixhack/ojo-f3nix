import { useState } from 'react';
import { Bell, Crosshair, ExternalLink, Send, Volume2, VolumeX, X } from 'lucide-react';
import type { RiskLevel, SocAlert } from '../types/geoeye';

interface AlertsModalProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: SocAlert[];
  soundEnabled: boolean;
  telegramReady: boolean;
  onToggleSound: () => void;
  onFlyTo: (lat: number, lon: number, height?: number) => void;
  onSendToTelegram: (alert: SocAlert) => void;
}

function sevLabelEs(s: RiskLevel): string {
  if (s === 'critical') return 'CRÍTICA';
  if (s === 'high') return 'ALTA';
  if (s === 'medium') return 'MEDIA';
  return 'INFO';
}

function sevStyle(s: RiskLevel) {
  if (s === 'critical') return 'bg-rose-500/20 border-rose-500/50 text-rose-200';
  if (s === 'high') return 'bg-orange-500/20 border-orange-500/50 text-orange-200';
  if (s === 'medium') return 'bg-amber-500/20 border-amber-500/50 text-amber-200';
  return 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200';
}

function catLabelEs(cat: SocAlert['category']): string {
  const map: Record<SocAlert['category'], string> = {
    'cyber-news': 'Ciberseguridad',
    'cisa-kev': 'CISA KEV (Exploit)',
    'asset-diff': 'Superficie Shodan',
    ssl: 'Certificado TLS',
    threat: 'Amenaza C2',
    'cable-seismic': 'Sismo + Cable',
    earthquake: 'Terremoto',
    military: 'Aviación',
    eonet: 'Clima / Desastre',
    'space-weather': 'Clima Espacial',
    'service-outage': 'Caída Servicio',
    outage: 'Red / Internet',
    geofence: 'Geocerca',
  };
  return map[cat] || cat;
}

type FilterGroup = 'all' | 'cyber' | 'quakes' | 'air' | 'climate' | 'net' | 'geofence';

export function AlertsModal({
  isOpen,
  onClose,
  alerts,
  soundEnabled,
  telegramReady,
  onToggleSound,
  onFlyTo,
  onSendToTelegram,
}: AlertsModalProps) {
  const [group, setGroup] = useState<FilterGroup>('all');

  if (!isOpen) return null;

  const matchesGroup = (a: SocAlert, g: FilterGroup): boolean => {
    if (g === 'all') return true;
    if (g === 'cyber')
      return (
        a.category === 'cyber-news' ||
        a.category === 'cisa-kev' ||
        a.category === 'asset-diff' ||
        a.category === 'ssl' ||
        a.category === 'threat'
      );
    if (g === 'quakes') return a.category === 'earthquake' || a.category === 'cable-seismic';
    if (g === 'air') return a.category === 'military';
    if (g === 'climate') return a.category === 'eonet' || a.category === 'space-weather';
    if (g === 'net') return a.category === 'outage' || a.category === 'space-weather' || a.category === 'service-outage';
    return a.category === 'geofence';
  };

  const visible = alerts.filter((a) => matchesGroup(a, group));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[88vh] rounded-2xl border border-amber-500/35 bg-[#070d1b]/95 shadow-2xl overflow-hidden flex flex-col text-xs">
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950/75 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-amber-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">CENTRO DE ALERTAS Y CIBERSEGURIDAD ({alerts.length})</h2>
              <p className="text-[11px] text-slate-400">
                Noticias de ciberseguridad en español, terremotos, aviones, desastres naturales, cortes BGP y geocercas
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleSound}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                soundEnabled
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
              }`}
              title="Activar/silenciar ping táctico"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              {soundEnabled ? 'Sonido ON' : 'Silencio'}
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 py-2.5 border-b border-slate-800/80 bg-slate-900/50 flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `Todas (${alerts.length})`],
              ['cyber', `Ciberseguridad (${alerts.filter((a) => matchesGroup(a, 'cyber')).length})`],
              ['quakes', `Terremotos (${alerts.filter((a) => matchesGroup(a, 'quakes')).length})`],
              ['air', `Aviones (${alerts.filter((a) => matchesGroup(a, 'air')).length})`],
              ['climate', `Clima (${alerts.filter((a) => matchesGroup(a, 'climate')).length})`],
              ['net', `Red BGP (${alerts.filter((a) => matchesGroup(a, 'net')).length})`],
              ['geofence', `Geocercas (${alerts.filter((a) => matchesGroup(a, 'geofence')).length})`],
            ] as Array<[FilterGroup, string]>
          ).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => setGroup(k)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                group === k
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5">
          {visible.length === 0 ? (
            <div className="text-center py-8 text-slate-400">
              Sin alertas activas en esta categoría en este momento.
            </div>
          ) : (
            visible.map((a) => (
              <div
                key={a.id}
                className="p-3 rounded-xl bg-slate-900/85 border border-slate-800 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] uppercase font-bold ${sevStyle(a.severity)}`}>
                      {sevLabelEs(a.severity)}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 font-mono text-[9px] text-cyan-300">
                      {catLabelEs(a.category)}
                    </span>
                    <span className="font-semibold text-slate-100">{a.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{a.detail}</p>
                  <div className="flex items-center gap-3 font-mono text-[9px] text-slate-500">
                    <span>{new Date(a.timestamp).toLocaleTimeString('es-AR')}</span>
                    {a.url && (
                      <a
                        href={a.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-cyan-300 hover:text-white underline font-sans text-[10px]"
                      >
                        Leer nota en español <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {typeof a.lat === 'number' && typeof a.lon === 'number' && (
                    <button
                      onClick={() => {
                        onFlyTo(a.lat!, a.lon!, 350_000);
                        onClose();
                      }}
                      className="p-1.5 rounded-lg bg-slate-950 border border-slate-700 text-cyan-300 hover:border-cyan-400 cursor-pointer"
                      title="Ubicar en el globo 3D"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {telegramReady && (
                    <button
                      onClick={() => onSendToTelegram(a)}
                      className="p-1.5 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                      title="Reenviar esta alerta a Telegram"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
