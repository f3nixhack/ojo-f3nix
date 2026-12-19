import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { AlertTriangle, Camera, Cpu, Play, Square, Upload, Video, X } from 'lucide-react';

interface DetectionBox {
  class: string;
  score: number;
  bbox: [number, number, number, number];
}

interface EdgeAiOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  initialStreamUrl?: string;
}

const VEHICLE_CLASSES = new Set(['car', 'truck', 'bus', 'motorcycle', 'bicycle']);

const CLASS_ES: Record<string, string> = {
  person: 'persona',
  car: 'auto',
  truck: 'camión',
  bus: 'colectivo',
  motorcycle: 'moto',
  bicycle: 'bicicleta',
  airplane: 'avión',
  train: 'tren',
  boat: 'barco',
  'traffic light': 'semáforo',
  'stop sign': 'señal pare',
  dog: 'perro',
  cat: 'gato',
  bird: 'ave',
  backpack: 'mochila',
  handbag: 'bolso',
  suitcase: 'valija',
  'cell phone': 'celular',
  laptop: 'notebook',
  keyboard: 'teclado',
  mouse: 'mouse',
  tv: 'pantalla',
  chair: 'silla',
  couch: 'sillón',
  bottle: 'botella',
  cup: 'taza',
  book: 'libro',
  clock: 'reloj',
};

function labelEs(cls: string): string {
  return (CLASS_ES[cls] || cls).toUpperCase();
}

export function EdgeAiOverlay({ isOpen, onClose, initialStreamUrl }: EdgeAiOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const modelRef = useRef<{ detect: (el: HTMLVideoElement) => Promise<DetectionBox[]> } | null>(null);

  const [status, setStatus] = useState<'idle' | 'loading-model' | 'running' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState('Elegí tu webcam, un archivo de video o un stream MediaMTX/MP4 con CORS.');
  const [customUrl, setCustomUrl] = useState(initialStreamUrl || '');
  const [counts, setCounts] = useState({ persons: 0, vehicles: 0, total: 0, fps: 0 });
  const [detections, setDetections] = useState<DetectionBox[]>([]);
  const [history, setHistory] = useState<Array<{ v: number; p: number }>>([]);
  const [vehicleThreshold, setVehicleThreshold] = useState(5);
  const [alertOnPerson, setAlertOnPerson] = useState(true);
  const lastSampleTsRef = useRef(0);

  useEffect(() => {
    if (initialStreamUrl) {
      setCustomUrl(initialStreamUrl);
    }
  }, [initialStreamUrl]);

  useEffect(() => {
    if (!isOpen) {
      stopAll();
    }
    return () => stopAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  function stopAll() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
      videoRef.current.removeAttribute('src');
    }
    setStatus('idle');
  }

  async function ensureModelLoaded() {
    if (modelRef.current) return modelRef.current;
    setStatus('loading-model');
    setStatusMsg('Cargando TensorFlow.js + COCO-SSD en tu GPU local ($0 servidor)...');
    const tf = await import('@tensorflow/tfjs');
    await tf.ready();
    const cocoSsd = await import('@tensorflow-models/coco-ssd');
    const model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
    modelRef.current = model as unknown as { detect: (el: HTMLVideoElement) => Promise<DetectionBox[]> };
    return modelRef.current;
  }

  function startDetectionLoop() {
    let lastTs = performance.now();
    let frameBusy = false;

    const tick = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const model = modelRef.current;
      if (!video || !canvas || !model) return;

      if (video.readyState >= 2 && video.videoWidth > 0 && !frameBusy) {
        frameBusy = true;
        try {
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }
          const preds = await model.detect(video);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            let persons = 0;
            let vehicles = 0;

            preds.forEach((p) => {
              if (p.score < 0.42) return;
              const [x, y, w, h] = p.bbox;
              const isPerson = p.class === 'person';
              const isVehicle = VEHICLE_CLASSES.has(p.class);
              if (isPerson) persons++;
              if (isVehicle) vehicles++;

              const color = isPerson ? '#10b981' : isVehicle ? '#22d3ee' : '#f59e0b';
              ctx.strokeStyle = color;
              ctx.lineWidth = 2.5;
              ctx.strokeRect(x, y, w, h);

              // Esquinas tácticas
              const label = `${labelEs(p.class)} ${Math.round(p.score * 100)}%`;
              ctx.font = '600 12px "JetBrains Mono", monospace';
              const textW = ctx.measureText(label).width + 10;
              ctx.fillStyle = 'rgba(4, 9, 20, 0.84)';
              ctx.fillRect(x, Math.max(0, y - 20), textW, 20);
              ctx.fillStyle = color;
              ctx.fillText(label, x + 5, Math.max(14, y - 6));
            });

            const now = performance.now();
            const fps = Math.round(1000 / Math.max(16, now - lastTs));
            lastTs = now;
            setCounts({ persons, vehicles, total: preds.length, fps });
            setDetections(preds.slice(0, 8));
            if (now - lastSampleTsRef.current >= 900) {
              lastSampleTsRef.current = now;
              setHistory((prev) => [...prev.slice(-39), { v: vehicles, p: persons }]);
            }
          }
        } catch {
          // Ignorar frame transitorio
        } finally {
          frameBusy = false;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }

  async function startWebcam() {
    try {
      stopAll();
      await ensureModelLoaded();
      setStatusMsg('Solicitando acceso a cámara local...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 540 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStatus('running');
      setStatusMsg('IA Edge activa en vivo sobre tu cámara (100% local en navegador).');
      startDetectionLoop();
    } catch (err) {
      setStatus('error');
      setStatusMsg(`No se pudo iniciar la webcam: ${(err as Error).message}`);
    }
  }

  async function startFileVideo(file: File) {
    try {
      stopAll();
      await ensureModelLoaded();
      const url = URL.createObjectURL(file);
      if (videoRef.current) {
        videoRef.current.crossOrigin = 'anonymous';
        videoRef.current.src = url;
        videoRef.current.loop = true;
        await videoRef.current.play();
      }
      setStatus('running');
      setStatusMsg(`Analizando video local: ${file.name}`);
      startDetectionLoop();
    } catch (err) {
      setStatus('error');
      setStatusMsg(`Error reproduciendo video: ${(err as Error).message}`);
    }
  }

  async function startStreamUrl(overrideUrl?: string) {
    const targetUrl = (overrideUrl ?? customUrl).trim();
    if (!targetUrl) return;
    if (overrideUrl) setCustomUrl(overrideUrl);
    try {
      stopAll();
      await ensureModelLoaded();
      const video = videoRef.current;
      if (!video) return;
      video.crossOrigin = 'anonymous';

      if (targetUrl.includes('.m3u8') && Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
        hlsRef.current = hls;
        await new Promise<void>((resolve, reject) => {
          hls.loadSource(targetUrl);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => resolve());
          hls.on(Hls.Events.ERROR, (_e, data) => {
            if (data.fatal) reject(new Error(data.details || 'Error HLS'));
          });
        });
        await video.play();
      } else {
        video.src = targetUrl;
        await video.play();
      }
      setStatus('running');
      setStatusMsg('IA Edge activa en vivo sobre stream CCTV (COCO-SSD en tu GPU local).');
      startDetectionLoop();
    } catch (err) {
      setStatus('error');
      setStatusMsg(
        `No se pudo leer el stream por CORS o codec (${(err as Error).message}). Probá con "Autopista LA (Caltrans HLS)", tu webcam o un MP4 local.`,
      );
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-cyan-500/35 bg-[#070d1a]/95 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800/90 bg-slate-950/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-wide text-slate-100">
                IA EDGE VISIÓN EN NAVEGADOR — TENSORFLOW.JS + COCO-SSD
              </h2>
              <p className="text-[11px] text-slate-400">
                Detección de personas y vehículos usando tu propia GPU ($0 costo de servidor · privacidad local)
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopAll();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="p-4 border-b border-slate-800/80 flex flex-wrap items-center gap-2.5 bg-slate-900/40">
          <button
            onClick={() => startStreamUrl('https://wzmedia.dot.ca.gov/D7/CCTV-196.stream/playlist.m3u8')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/20 text-amber-200 border border-amber-400/45 hover:bg-amber-500/30 cursor-pointer"
          >
            <Video className="w-3.5 h-3.5" />
            Autopista LA en Vivo (HLS)
          </button>

          <button
            onClick={startWebcam}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            Webcam Local
          </button>

          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/25 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Probar con Video MP4/WebM
            <input
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) startFileVideo(file);
              }}
            />
          </label>

          <div className="flex-1 min-w-[240px] flex items-center gap-1.5">
            <input
              type="text"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="URL MP4/WebM o stream MediaMTX con CORS..."
              className="flex-1 bg-slate-950/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              onClick={() => startStreamUrl()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 cursor-pointer"
            >
              <Play className="w-3 h-3" />
              Analizar
            </button>
          </div>

          {status === 'running' && (
            <button
              onClick={stopAll}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 cursor-pointer"
            >
              <Square className="w-3 h-3" />
              Detener
            </button>
          )}
        </div>

        {/* Video + Canvas Stage */}
        <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-y-auto">
          <div className="lg:col-span-8 relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950 min-h-[300px] flex items-center justify-center">
            <video ref={videoRef} muted playsInline className="w-full h-full max-h-[420px] object-contain" />
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0 w-full h-full object-contain"
            />
            {status !== 'running' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-slate-950/80">
                <Video className="w-10 h-10 text-cyan-400/60 mb-2" />
                <p className="text-xs font-medium text-slate-300 max-w-md">{statusMsg}</p>
                <p className="text-[11px] text-slate-500 mt-2 max-w-md">
                  Nota técnica: Los iframes de YouTube bloquean lectura de píxeles por seguridad del navegador (CORS).
                  Para IA en vivo sobre tus cámaras CCTV usá MediaMTX / go2rtc con CORS o probá con tu webcam/video MP4.
                </p>
              </div>
            )}
          </div>

          {/* Telemetry, Traffic Flow Chart & Threshold Alerts */}
          <div className="lg:col-span-4 space-y-3">
            {status === 'running' &&
              (counts.vehicles >= vehicleThreshold || (alertOnPerson && counts.persons > 0)) && (
                <div className="p-2.5 rounded-xl bg-rose-950/75 border border-rose-500/60 flex items-center gap-2 text-rose-200 animate-pulse text-xs font-semibold">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>
                    {counts.vehicles >= vehicleThreshold
                      ? `ALERTA CONGESTIÓN: ${counts.vehicles} vehículos (umbral ≥ ${vehicleThreshold})`
                      : `ALERTA PERÍMETRO: ${counts.persons} persona(s) detectada(s)`}
                  </span>
                </div>
              )}

            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Personas</div>
                <div className="text-xl font-bold font-mono text-emerald-400">{counts.persons}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Vehículos</div>
                <div className="text-xl font-bold font-mono text-cyan-400">{counts.vehicles}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Objetos</div>
                <div className="text-xl font-bold font-mono text-amber-300">{counts.total}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Inferencia</div>
                <div className="text-xl font-bold font-mono text-slate-200">{counts.fps} FPS</div>
              </div>
            </div>

            {/* Live Traffic Flow Sparkline Chart */}
            <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <span>Flujo Vehicular en Vivo</span>
                <span className="font-mono text-cyan-300">Autos · Personas</span>
              </div>
              <svg viewBox="0 0 240 62" className="w-full h-16 bg-slate-950/80 rounded-lg border border-slate-800/80">
                {history.length > 1 && (() => {
                  const maxVal = Math.max(vehicleThreshold + 2, ...history.map((h) => Math.max(h.v, h.p)));
                  const toPts = (vals: number[]) =>
                    vals
                      .map((val, idx) => {
                        const x = (idx / Math.max(1, vals.length - 1)) * 232 + 4;
                        const y = 56 - (val / maxVal) * 48;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ');
                  const threshY = 56 - (vehicleThreshold / maxVal) * 48;
                  return (
                    <>
                      <line
                        x1="0"
                        y1={threshY}
                        x2="240"
                        y2={threshY}
                        stroke="#f43f5e"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                        opacity="0.55"
                      />
                      <polyline fill="none" stroke="#22d3ee" strokeWidth="2" points={toPts(history.map((h) => h.v))} />
                      <polyline fill="none" stroke="#10b981" strokeWidth="1.6" points={toPts(history.map((h) => h.p))} />
                    </>
                  );
                })()}
              </svg>
              <div className="flex items-center justify-between gap-2 text-[10px] text-slate-300">
                <label className="flex items-center gap-1.5">
                  Umbral autos:
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={vehicleThreshold}
                    onChange={(e) => setVehicleThreshold(Math.max(1, Number(e.target.value) || 5))}
                    className="w-12 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 font-mono text-cyan-300"
                  />
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alertOnPerson}
                    onChange={(e) => setAlertOnPerson(e.target.checked)}
                    className="accent-emerald-400"
                  />
                  Alerta persona
                </label>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Detecciones Activas
              </div>
              {detections.length === 0 ? (
                <div className="text-xs text-slate-500">Sin objetos detectados aún.</div>
              ) : (
                <div className="space-y-1 max-h-[120px] overflow-y-auto pr-1">
                  {detections.map((d, i) => (
                    <div
                      key={`${d.class}-${i}`}
                      className="flex items-center justify-between text-xs px-2 py-1 rounded bg-slate-950/70 border border-slate-800/80"
                    >
                      <span className="font-mono text-slate-200 uppercase">{labelEs(d.class)}</span>
                      <span className="font-mono text-cyan-300">{Math.round(d.score * 100)}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
