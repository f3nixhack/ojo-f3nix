import { useState } from 'react';
import { CheckCircle2, Cloud, Database, LogOut, ShieldCheck, X } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, signInWithGoogle, signInWithMagicLink, signOutSupabase } from '../lib/supabase';

interface SupabaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onSyncNow: () => void;
}

export function SupabaseModal({ isOpen, onClose, user, onSyncNow }: SupabaseModalProps) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    const { error } = await signInWithMagicLink(email.trim());
    setBusy(false);
    setMessage(error ? `Error: ${error}` : 'Te enviamos un enlace mágico a tu correo para iniciar sesión.');
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-emerald-500/35 bg-[#070e1c]/95 shadow-2xl overflow-hidden text-xs">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">SUPABASE CLOUD + POSTGIS ($0/MES)</h2>
              <p className="text-[11px] text-slate-400">
                Base geoespacial, RLS Zero-Trust, Realtime y Edge Functions
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {isSupabaseConfigured ? (
            <>
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex items-center gap-2.5 text-emerald-200">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
                <div>
                  <div className="font-bold">Proyecto Supabase conectado</div>
                  <div className="text-[11px] text-emerald-300/80">
                    PostGIS, RLS y Realtime habilitados para tus cámaras privadas y activos Shodan.
                  </div>
                </div>
              </div>

              {user ? (
                <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase text-slate-400">Operador autenticado</div>
                      <div className="text-sm font-semibold text-white">{user.email}</div>
                    </div>
                    <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={onSyncNow}
                      className="flex-1 px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 font-semibold hover:bg-emerald-500/30 cursor-pointer"
                    >
                      Sincronizar con PostGIS
                    </button>
                    <button
                      onClick={() => signOutSupabase()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Salir
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <button
                    onClick={async () => {
                      const { error } = await signInWithGoogle();
                      if (error) setMessage(error);
                    }}
                    className="w-full py-2 rounded-lg bg-white text-slate-950 font-bold hover:bg-slate-200 cursor-pointer"
                  >
                    Ingresar con Google (RLS privado)
                  </button>
                  <form onSubmit={handleMagicLink} className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tu@email.com (Magic Link)"
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-semibold cursor-pointer"
                    >
                      Enviar
                    </button>
                  </form>
                  {message && <div className="text-[11px] text-cyan-300">{message}</div>}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/35 flex items-start gap-2.5">
                <Cloud className="w-5 h-5 shrink-0 text-cyan-400 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold text-cyan-200">Modo Local Activo (100% Operativo sin cuentas)</div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Ahora mismo todos los feeds en vivo (Shodan InternetDB, USGS, NASA EONET, CelesTrak, adsb.lol y
                    TeleGeography) funcionan directo vía proxy local y tus nodos/cámaras se guardan en este navegador.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 text-[11px] text-slate-300">
                <div className="font-bold uppercase tracking-wider text-slate-400">
                  Cómo conectar tu Supabase Free en 3 pasos:
                </div>
                <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                  <li>
                    Creá un proyecto gratis en{' '}
                    <a
                      href="https://supabase.com/dashboard"
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-300 underline"
                    >
                      supabase.com/dashboard
                    </a>{' '}
                    (sin tarjeta).
                  </li>
                  <li>
                    Abrí <strong className="text-white">SQL Editor</strong> y ejecutá el archivo{' '}
                    <code className="px-1.5 py-0.5 rounded bg-slate-900 text-emerald-300">
                      supabase/migrations/0001_init_geoeye_f3nix.sql
                    </code>{' '}
                    (crea PostGIS, tablas, RLS y Realtime).
                  </li>
                  <li>
                    Copiá <code className="px-1 py-0.5 rounded bg-slate-900 text-cyan-300">.env.example</code> a{' '}
                    <code className="px-1 py-0.5 rounded bg-slate-900 text-cyan-300">.env.local</code>, pegá{' '}
                    <code className="text-emerald-300">VITE_SUPABASE_URL</code> y{' '}
                    <code className="text-emerald-300">VITE_SUPABASE_ANON_KEY</code>, y reiniciá Vite.
                  </li>
                </ol>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
