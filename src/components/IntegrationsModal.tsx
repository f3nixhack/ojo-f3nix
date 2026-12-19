import { useEffect, useState } from 'react';
import { ArrowUpCircle, Building2, Cloud, Gift, RefreshCw, Send, Settings, ShieldCheck, Video, X } from 'lucide-react';
import type { AppUpdateInfo, IntegrationSettings } from '../types/geoeye';
import { sendTelegramAlert } from '../lib/api';
import {
  getAndroidAdFreeMinutes,
  isAndroidApp,
  isAndroidPrivacyOptionsRequired,
  openAndroidPrivacyOptions,
  requestAndroidRewardedAdFree,
} from '../lib/androidBridge';

interface IntegrationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: IntegrationSettings;
  updateInfo: AppUpdateInfo | null;
  isCheckingUpdate: boolean;
  onCheckUpdate: () => void;
  onOpenUpdateModal: () => void;
  onSave: (next: IntegrationSettings) => void;
  onOpenSupabase: () => void;
}

export function IntegrationsModal({
  isOpen,
  onClose,
  settings,
  updateInfo,
  isCheckingUpdate,
  onCheckUpdate,
  onOpenUpdateModal,
  onSave,
  onOpenSupabase,
}: IntegrationsModalProps) {
  const [draft, setDraft] = useState<IntegrationSettings>(settings);
  const [tgStatus, setTgStatus] = useState<string | null>(null);
  const [testingTg, setTestingTg] = useState(false);
  const androidNative = isAndroidApp();
  const [adFreeMinutes, setAdFreeMinutes] = useState<number>(() => getAndroidAdFreeMinutes());
  const [privacyRequired, setPrivacyRequired] = useState<boolean>(() => isAndroidPrivacyOptionsRequired());

  useEffect(() => {
    if (isOpen && androidNative) {
      setAdFreeMinutes(getAndroidAdFreeMinutes());
      setPrivacyRequired(isAndroidPrivacyOptionsRequired());
    }
  }, [isOpen, androidNative]);

  if (!isOpen) return null;

  async function handleTestTelegram() {
    if (!draft.telegramBotToken.trim() || !draft.telegramChatId.trim()) {
      setTgStatus('Completá Bot Token y Chat ID primero.');
      return;
    }
    setTestingTg(true);
    setTgStatus(null);
    try {
      await sendTelegramAlert(
        draft.telegramBotToken.trim(),
        draft.telegramChatId.trim(),
        '🛰️ <b>Ojo F3nix</b>\nConexión de alertas tácticas verificada correctamente.',
      );
      setTgStatus('✓ Mensaje de prueba enviado a tu Telegram.');
    } catch (e) {
      setTgStatus(`Error: ${(e as Error).message}`);
    } finally {
      setTestingTg(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl max-h-[90vh] rounded-2xl border border-cyan-500/35 bg-[#070d1b]/95 shadow-2xl overflow-hidden flex flex-col text-xs">
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950/75 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 text-cyan-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">INTEGRACIONES Y CLAVES GRATUITAS ($0)</h2>
              <p className="text-[11px] text-slate-400">
                Se guardan solo en tu navegador local (nunca se suben a repositorios)
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* 1. Telegram Bot */}
          <div className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sky-300">
                <Send className="w-4 h-4" />
                Alertas Automáticas a Telegram
              </div>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.telegramAutoAlerts}
                  onChange={(e) => setDraft({ ...draft, telegramAutoAlerts: e.target.checked })}
                  className="accent-sky-400"
                />
                Envío automático
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="password"
                value={draft.telegramBotToken}
                onChange={(e) => setDraft({ ...draft, telegramBotToken: e.target.value })}
                placeholder="Bot Token (@BotFather)"
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono text-slate-100"
              />
              <input
                type="text"
                value={draft.telegramChatId}
                onChange={(e) => setDraft({ ...draft, telegramChatId: e.target.value })}
                placeholder="Chat ID (ej: 123456789)"
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono text-slate-100"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400">
                Notifica puertos nuevos, SSL &lt; 15d o eventos dentro de tus geocercas.
              </span>
              <button
                type="button"
                onClick={handleTestTelegram}
                disabled={testingTg}
                className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/45 text-sky-200 hover:bg-sky-500/30 font-semibold cursor-pointer shrink-0"
              >
                {testingTg ? 'Enviando...' : 'Probar Bot'}
              </button>
            </div>
            {tgStatus && <div className="text-[11px] text-cyan-300">{tgStatus}</div>}
          </div>

          {/* 2. Windy Webcams */}
          <div className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-cyan-300">
              <Video className="w-4 h-4" />
              Windy Webcams API v3 (Gratis — Argentina, LatAm y Mundo)
            </div>
            <input
              type="password"
              value={draft.windyApiKey}
              onChange={(e) => setDraft({ ...draft, windyApiKey: e.target.value })}
              placeholder="Pegá tu Windy Webcams API Key gratuita (api.windy.com)"
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono text-slate-100"
            />
            <p className="text-[10px] text-slate-400">
              Desbloquea el botón <strong>&quot;Cargar Cámaras Windy aquí&quot;</strong> en la pestaña Cámaras para traer
              miles de webcams fijas en vivo en cualquier región del mapa.
            </p>
          </div>

          {/* 3. Cesium Ion 3D Buildings */}
          <div className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-amber-300">
              <Building2 className="w-4 h-4" />
              Cesium Ion Free Token (Edificios 3D OSM Reales)
            </div>
            <input
              type="password"
              value={draft.cesiumIonToken}
              onChange={(e) => setDraft({ ...draft, cesiumIonToken: e.target.value })}
              placeholder="Pegá tu Cesium Ion Access Token gratis (ion.cesium.com)"
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono text-slate-100"
            />
            <p className="text-[10px] text-slate-400">
              Cuenta gratuita sin tarjeta. Luego activá la capa <strong>Edificios 3D OSM</strong> en Capas.
            </p>
          </div>

          {/* 4. Automation switches */}
          <div className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-100">Auto-scan de vuelos al mover el globo</div>
                <div className="text-[10px] text-slate-400">
                  Carga automáticamente vuelos ADS-B reales en el cuadrante que estés mirando (&lt; 2500 km alt).
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.autoScanFlights}
                onChange={(e) => setDraft({ ...draft, autoScanFlights: e.target.checked })}
                className="accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer pt-2 border-t border-slate-800">
              <div>
                <div className="font-semibold text-slate-100">Monitor continuo de activos Shodan (cada 5 min)</div>
                <div className="text-[10px] text-slate-400">
                  Re-escanea tus IPs/dominios en segundo plano y compara puertos/CVEs &quot;antes vs ahora&quot;.
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.autoMonitorAssets}
                onChange={(e) => setDraft({ ...draft, autoMonitorAssets: e.target.checked })}
                className="accent-emerald-400"
              />
            </label>
          </div>

          {/* 5. Actualizaciones desde GitHub (solo PC/Web) o Controles Android */}
          {androidNative ? (
            <div className="p-3.5 rounded-xl bg-slate-900/75 border border-emerald-500/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                    <Gift className="w-4 h-4 shrink-0" />
                    Ojo F3nix Android · Modo Sin Banner
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {adFreeMinutes > 0
                      ? `Banner oculto activo (${adFreeMinutes} min restantes).`
                      : 'Opcional: mirá 1 anuncio corto para ocultar el banner inferior durante 2 horas.'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    requestAndroidRewardedAdFree((granted, mins) => {
                      if (granted) setAdFreeMinutes(mins);
                    });
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/30 font-bold cursor-pointer shrink-0"
                >
                  {adFreeMinutes > 0 ? `${adFreeMinutes} min` : 'Quitar 2 hs'}
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                <a
                  href="https://ojo-f3nix-kvpr.vercel.app/privacidad"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[10.5px] text-cyan-300 hover:underline"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Política de Privacidad
                </a>
                {privacyRequired && (
                  <button
                    type="button"
                    onClick={() => openAndroidPrivacyOptions()}
                    className="px-2 py-1 rounded-md bg-slate-950 border border-slate-700 text-slate-200 text-[10.5px] cursor-pointer"
                  >
                    Privacidad de anuncios (GDPR)
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                  <ArrowUpCircle className="w-4 h-4 shrink-0" />
                  Actualizaciones de Ojo F3nix (v{updateInfo?.currentVersion ?? '1.4.0'})
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {updateInfo?.updateAvailable
                    ? `Nueva versión v${updateInfo.latestVersion} disponible para descargar.`
                    : 'Comprueba automáticamente nuevas versiones en GitHub Releases.'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {updateInfo?.updateAvailable ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenUpdateModal();
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400 cursor-pointer"
                  >
                    Actualizar v{updateInfo.latestVersion}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isCheckingUpdate}
                    onClick={onCheckUpdate}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-cyan-300 hover:border-cyan-400/50 font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                    {isCheckingUpdate ? 'Buscando...' : 'Buscar actualización'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/75 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSupabase();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-emerald-300 hover:border-emerald-400/50 font-semibold cursor-pointer"
          >
            <Cloud className="w-3.5 h-3.5" />
            Estado Supabase / PostGIS
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="px-4 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-bold hover:bg-cyan-400 cursor-pointer"
            >
              Guardar Configuración
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
