import { useState } from 'react';
import { Globe, MapPin, ShieldCheck, Video, X } from 'lucide-react';

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: (dontShowAgain: boolean) => void;
  onPickMyCity: (dontShowAgain: boolean) => void;
  onPickCameras: (dontShowAgain: boolean) => void;
  onPickSecurity: (dontShowAgain: boolean) => void;
}

export function WelcomeModal({
  isOpen,
  onClose,
  onPickMyCity,
  onPickCameras,
  onPickSecurity,
}: WelcomeModalProps) {
  const [dontShow, setDontShow] = useState(true);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4">
      <div className="w-full max-w-xl max-h-[86vh] overflow-y-auto rounded-2xl border border-cyan-500/40 bg-[#070d1b]/98 shadow-2xl text-xs">
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_12px_#34d399] animate-pulse" />
            <div>
              <h2 className="text-base font-bold tracking-wide text-white">BIENVENIDO A OJO F3NIX</h2>
              <p className="text-[11px] text-cyan-300">
                El mundo en vivo en 3D · 100% gratis, en español y sin registro
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose(dontShow)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-300 leading-relaxed">
            Elegí por dónde querés empezar (después podés activar o apagar cualquier capa libremente desde el panel izquierdo):
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onPickMyCity(dontShow)}
              className="text-left p-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/45 transition cursor-pointer space-y-1"
            >
              <div className="flex items-center gap-2 font-bold text-emerald-200 text-xs">
                <MapPin className="w-4 h-4 text-emerald-400" />
                Ver Mi Ciudad Ahora
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                Clima, si llueve en las próximas 12 hs, cuándo pasa la ISS hoy, sismos y vuelos cerca tuyo.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onPickCameras(dontShow)}
              className="text-left p-3.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/45 transition cursor-pointer space-y-1"
            >
              <div className="flex items-center gap-2 font-bold text-cyan-200 text-xs">
                <Video className="w-4 h-4 text-cyan-400" />
                Cámaras del Mundo en Vivo
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                +350 cámaras y videos en directo dentro de la app: Argentina, Noruega, Alemania, España, Londres, Taiwán, Indonesia, Islandia, Alaska, EE. UU., Canadá y NASA ISS.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onPickSecurity(dontShow)}
              className="text-left p-3.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45 transition cursor-pointer space-y-1"
            >
              <div className="flex items-center gap-2 font-bold text-amber-200 text-xs">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                ¿Estoy Seguro? (Link / Clave)
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                Chequeá en privado si tu contraseña se filtró o si un enlace de WhatsApp/mail es phishing.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onClose(dontShow)}
              className="text-left p-3.5 rounded-xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-700 transition cursor-pointer space-y-1"
            >
              <div className="flex items-center gap-2 font-bold text-slate-100 text-xs">
                <Globe className="w-4 h-4 text-sky-400" />
                Explorar el Globo 3D
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Ir directo al mapa con aviones, satélites, sismos, dólar, radios del mundo y ciberseguridad.
              </p>
            </button>
          </div>

          <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-[11px] text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={dontShow}
                onChange={(e) => setDontShow(e.target.checked)}
                className="accent-cyan-400"
              />
              No volver a mostrar al inicio
            </label>
            <span className="font-mono text-[10px] text-slate-500">v1.8.0 · Stack $0</span>
          </div>
        </div>
      </div>
    </div>
  );
}
