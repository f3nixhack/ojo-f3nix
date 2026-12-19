import { useEffect, useState } from 'react';
import { ArrowUpCircle, CheckCircle2, Download, ExternalLink, RefreshCw, X } from 'lucide-react';
import type { AppUpdateInfo } from '../types/geoeye';

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  updateInfo: AppUpdateInfo | null;
  isChecking: boolean;
  onCheckNow: () => void;
}

export function UpdateModal({ isOpen, onClose, updateInfo, isChecking, onCheckNow }: UpdateModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<{
    percent: number;
    downloadedMb: number;
    totalMb: number;
    status: 'idle' | 'downloading' | 'launching' | 'done' | 'error';
    message?: string;
  }>({ percent: 0, downloadedMb: 0, totalMb: 0, status: 'idle' });

  const isDesktop = Boolean(typeof window !== 'undefined' && window.ojoF3nixDesktop?.isDesktop);

  useEffect(() => {
    if (!isOpen || !window.ojoF3nixDesktop?.onUpdateProgress) return;
    const unsub = window.ojoF3nixDesktop.onUpdateProgress((ev) => {
      setProgress({
        percent: ev.percent,
        downloadedMb: ev.downloadedMb,
        totalMb: ev.totalMb,
        status: ev.status,
        message: ev.message,
      });
      if (ev.status === 'done' || ev.status === 'error') {
        setDownloading(false);
      }
    });
    return unsub;
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleDesktopInstall(url: string, filename: string) {
    if (!window.ojoF3nixDesktop) return;
    setDownloading(true);
    setProgress({ percent: 0, downloadedMb: 0, totalMb: 0, status: 'downloading', message: 'Iniciando descarga...' });
    const res = await window.ojoF3nixDesktop.downloadAndRunUpdate(url, filename);
    if (!res.ok) {
      setDownloading(false);
      setProgress({
        percent: 0,
        downloadedMb: 0,
        totalMb: 0,
        status: 'error',
        message: res.error || 'Error al descargar la actualización.',
      });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-emerald-500/40 bg-[#070d1b]/95 shadow-2xl overflow-hidden flex flex-col text-xs">
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {updateInfo?.updateAvailable ? (
              <ArrowUpCircle className="w-4 h-4 text-emerald-400" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-cyan-400" />
            )}
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                {updateInfo?.updateAvailable ? 'ACTUALIZACIÓN DISPONIBLE' : 'ACTUALIZACIONES DE OJO F3NIX'}
              </h2>
              <p className="text-[11px] text-slate-400">
                Verificación oficial vía GitHub Releases (`f3nixhack/ojo-f3nix`)
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Version summary */}
          <div className="grid grid-cols-2 gap-2.5 font-mono text-center">
            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
              <div className="text-[10px] text-slate-400">VERSIÓN ACTUAL</div>
              <div className="text-sm font-bold text-slate-200 mt-0.5">
                v{updateInfo?.currentVersion ?? '1.0.0'}
              </div>
            </div>
            <div
              className={`p-2.5 rounded-xl border ${
                updateInfo?.updateAvailable
                  ? 'bg-emerald-950/45 border-emerald-500/45'
                  : 'bg-slate-900/90 border-slate-800'
              }`}
            >
              <div className="text-[10px] text-slate-400">ÚLTIMA EN GITHUB</div>
              <div
                className={`text-sm font-bold mt-0.5 ${
                  updateInfo?.updateAvailable ? 'text-emerald-300' : 'text-cyan-300'
                }`}
              >
                v{updateInfo?.latestVersion ?? updateInfo?.currentVersion ?? '1.0.0'}
              </div>
            </div>
          </div>

          {/* Release notes */}
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
            <div className="font-semibold text-slate-200">
              {updateInfo?.releaseName || 'Estado de la versión'}
            </div>
            <p className="text-[11px] text-slate-300 whitespace-pre-wrap max-h-40 overflow-y-auto leading-relaxed">
              {updateInfo?.releaseNotes ||
                'Ya tenés instalada la última versión de Ojo F3nix. Tus claves, notas y geocercas se mantienen guardadas entre actualizaciones.'}
            </p>
          </div>

          {/* Desktop Download Progress Bar */}
          {progress.status !== 'idle' && (
            <div
              className={`p-3 rounded-xl border space-y-1.5 ${
                progress.status === 'error'
                  ? 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                  : 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span>
                  {progress.message ||
                    (progress.status === 'downloading'
                      ? `Descargando... ${progress.downloadedMb} MB${progress.totalMb ? ` / ${progress.totalMb} MB` : ''}`
                      : 'Listo')}
                </span>
                {progress.status === 'downloading' && <strong>{progress.percent}%</strong>}
              </div>
              {(progress.status === 'downloading' || progress.status === 'launching' || progress.status === 'done') && (
                <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-200"
                    style={{ width: `${Math.max(4, progress.percent)}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Action Buttons */}
          {updateInfo?.updateAvailable ? (
            <div className="space-y-2">
              {isDesktop && updateInfo.installerUrl ? (
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() =>
                    handleDesktopInstall(
                      updateInfo.installerUrl!,
                      updateInfo.installerName || `Ojo-F3nix-Setup-${updateInfo.latestVersion}.exe`,
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer disabled:opacity-55"
                >
                  <Download className="w-4 h-4" />
                  {downloading ? 'Descargando instalador...' : `Descargar e Instalar v${updateInfo.latestVersion} ahora`}
                </button>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {updateInfo.installerUrl && (
                    <a
                      href={updateInfo.installerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Instalador Windows (.exe)
                    </a>
                  )}
                  {updateInfo.portableUrl && (
                    <a
                      href={updateInfo.portableUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Portable Windows (.exe)
                    </a>
                  )}
                </div>
              )}

              {!isDesktop && (
                <div className="text-[10px] text-slate-400 bg-slate-900/70 border border-slate-800 rounded-lg px-3 py-2">
                  Si instalaste Ojo F3nix desde el código fuente, también podés actualizarlo con 1 doble clic en{' '}
                  <code className="text-cyan-300">ACTUALIZAR-OJO-F3NIX.bat</code>.
                </div>
              )}

              <a
                href={updateInfo.releaseUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
              >
                Ver lanzamiento completo en GitHub <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <a
                href={updateInfo?.releaseUrl || 'https://github.com/f3nixhack/ojo-f3nix/releases'}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300 hover:text-cyan-200 underline"
              >
                Ver historial en GitHub <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                disabled={isChecking}
                onClick={onCheckNow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                {isChecking ? 'Buscando...' : 'Buscar de nuevo'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
