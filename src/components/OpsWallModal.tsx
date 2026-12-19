import { useState } from 'react';
import { Crosshair, Grid2x2, Grid3x3, Plus, Trash2, Video, X } from 'lucide-react';
import type { CameraFeed } from '../types/geoeye';
import { CameraPlayer } from './CameraPlayer';

interface OpsWallModalProps {
  isOpen: boolean;
  onClose: () => void;
  cameras: CameraFeed[];
  pinnedIds: string[];
  onTogglePin: (id: string) => void;
  onAddCamera: (cam: CameraFeed) => void;
  onDeleteCamera: (id: string) => void;
  onFlyToCamera: (cam: CameraFeed) => void;
}

export function OpsWallModal({
  isOpen,
  onClose,
  cameras,
  pinnedIds,
  onTogglePin,
  onAddCamera,
  onDeleteCamera,
  onFlyToCamera,
}: OpsWallModalProps) {
  const [gridCols, setGridCols] = useState<2 | 3>(2);
  const [filter, setFilter] = useState<'all' | 'video' | 'americas' | 'europe' | 'asia' | 'own'>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  const [name, setName] = useState('');
  const [city, setCity] = useState('Buenos Aires');
  const [streamType, setStreamType] = useState<CameraFeed['stream_type']>('webrtc');
  const [streamUrl, setStreamUrl] = useState('http://localhost:8889/cam1/');
  const [lat, setLat] = useState('-34.6037');
  const [lon, setLon] = useState('-58.3816');
  const [heading, setHeading] = useState('90');
  const [fov, setFov] = useState('68');

  if (!isOpen) return null;

  const pinnedCameras = cameras.filter((c) => pinnedIds.includes(c.id));
  const filteredCatalog = cameras.filter((c) => {
    if (filter === 'video') return c.stream_type === 'hls' || c.stream_type === 'mp4';
    if (filter === 'americas') return c.country === 'Argentina' || c.country === 'USA' || c.country === 'EE. UU.';
    if (filter === 'europe')
      return (
        c.country === 'UK' ||
        c.country === 'Reino Unido' ||
        c.country === 'España' ||
        c.country === 'Finlandia' ||
        c.country === 'Italia'
      );
    if (filter === 'asia') return c.country === 'Singapur' || c.country === 'Hong Kong' || c.country === 'Japan' || c.country === 'Japón';
    if (filter === 'own') return !c.is_public;
    return true;
  });
  const displayCameras = pinnedCameras.length > 0 ? pinnedCameras : filteredCatalog.slice(0, 4);

  function handleCreateCamera(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !streamUrl.trim()) return;
    let normalizedUrl = streamUrl.trim();
    // Si pegó un link normal de YouTube (watch?v=...), convertir automáticamente a embed
    if (streamType === 'youtube' && normalizedUrl.includes('watch?v=')) {
      const id = new URL(normalizedUrl).searchParams.get('v');
      if (id) normalizedUrl = `https://www.youtube.com/embed/${id}?autoplay=1&mute=1`;
    }
    const newCam: CameraFeed = {
      id: `cam-own-${Date.now()}`,
      name: name.trim(),
      city: city.trim() || 'Local',
      country: 'Propia',
      category: streamType === 'youtube' ? 'public' : 'own_cctv',
      stream_type: streamType,
      stream_url: normalizedUrl,
      lat: Number(lat) || -34.6037,
      lon: Number(lon) || -58.3816,
      altitude_m: 35,
      heading_deg: Number(heading) || 0,
      fov_deg: Math.min(120, Math.max(25, Number(fov) || 65)),
      range_m: 1100,
      is_public: false,
      ai_enabled: streamType === 'hls' || streamType === 'webrtc',
      description:
        streamType === 'webrtc'
          ? 'Cámara propia RTSP → WebRTC vía MediaMTX / go2rtc (privada)'
          : 'Cámara personalizada agregada por el operador.',
    };
    onAddCamera(newCam);
    setName('');
    setShowAddForm(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5">
      <div className="w-full max-w-6xl max-h-[92vh] rounded-2xl border border-cyan-500/35 bg-[#060b16]/95 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-800 bg-slate-950/75">
          <div className="flex items-center gap-2.5">
            <Video className="w-4 h-4 text-cyan-400" />
            <div>
              <h2 className="text-sm font-bold tracking-wider text-slate-100">
                MURO DE CÁMARAS — MONITOREO EN VIVO
              </h2>
              <p className="text-[11px] text-slate-400">
                Cámaras públicas abiertas + tus cámaras CCTV propias (MediaMTX / go2rtc WebRTC)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setGridCols(2)}
              className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                gridCols === 2
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                  : 'border-slate-700 text-slate-400 hover:text-white'
              }`}
              title="Mosaico 2x2"
            >
              <Grid2x2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setGridCols(3)}
              className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                gridCols === 3
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                  : 'border-slate-700 text-slate-400 hover:text-white'
              }`}
              title="Mosaico 3x3"
            >
              <Grid3x3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-500/20 text-purple-200 border border-purple-400/40 hover:bg-purple-500/30 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar Cámara (CCTV / MediaMTX / YouTube)
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Add Custom Camera Form */}
        {showAddForm && (
          <form
            onSubmit={handleCreateCamera}
            className="p-4 border-b border-slate-800 bg-slate-900/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs"
          >
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-1">Nombre de Cámara</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Mi Garaje RTSP / Bariloche Live"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-1">Protocolo / Fuente</label>
              <select
                value={streamType}
                onChange={(e) => setStreamType(e.target.value as CameraFeed['stream_type'])}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
              >
                <option value="webrtc">WebRTC / MediaMTX / go2rtc (iframe)</option>
                <option value="youtube">YouTube Live (URL o embed)</option>
                <option value="hls">Video directo (HLS / MP4)</option>
                <option value="mjpeg">MJPEG (HTTP snapshot/stream)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[10px] uppercase text-slate-400 mb-1">URL del Stream</label>
              <input
                required
                value={streamUrl}
                onChange={(e) => setStreamUrl(e.target.value)}
                placeholder="http://localhost:8889/cam1/ o https://www.youtube.com/watch?v=..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-1">Ciudad</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] uppercase text-slate-400 mb-1">Latitud</label>
                <input
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase text-slate-400 mb-1">Longitud</label>
                <input
                  value={lon}
                  onChange={(e) => setLon(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100 font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] uppercase text-slate-400 mb-1">Azimut Cono (°)</label>
                <input
                  type="number"
                  min={0}
                  max={360}
                  value={heading}
                  onChange={(e) => setHeading(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase text-slate-400 mb-1">FOV (°)</label>
                <input
                  type="number"
                  min={25}
                  max={120}
                  value={fov}
                  onChange={(e) => setFov(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100 font-mono"
                />
              </div>
            </div>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="flex-1 px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-bold hover:bg-cyan-400 cursor-pointer"
              >
                Guardar en Globo 3D
              </button>
            </div>
          </form>
        )}

        {/* Camera Mosaic Grid */}
        <div className="p-4 overflow-y-auto space-y-4">
          <div className={`grid gap-3 ${gridCols === 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'}`}>
            {displayCameras.map((cam) => (
              <div
                key={cam.id}
                className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950/90 flex flex-col"
              >
                <div className="px-3 py-2 flex items-center justify-between border-b border-slate-800/80 bg-slate-900/60">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                      <span className="text-xs font-semibold text-slate-100 truncate">{cam.name}</span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {cam.city} · Azimut {cam.heading_deg}° · Ángulo {cam.fov_deg}°
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        onFlyToCamera(cam);
                        onClose();
                      }}
                      className="p-1 rounded hover:bg-slate-800 text-cyan-400 cursor-pointer"
                      title="Ubicar en globo 3D"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                    </button>
                    {!cam.is_public && (
                      <button
                        onClick={() => onDeleteCamera(cam.id)}
                        className="p-1 rounded hover:bg-slate-800 text-rose-400 cursor-pointer"
                        title="Eliminar cámara"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <CameraPlayer cam={cam} heightClass={gridCols === 3 ? 'h-44' : 'h-56'} />
              </div>
            ))}
          </div>

          {/* Filter + Selector pills to pin/unpin cameras */}
          <div className="pt-2 border-t border-slate-800/80 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400 font-semibold mr-1">Filtrar catálogo ({cameras.length}):</span>
              {(
                [
                  ['all', 'Todas'],
                  ['video', 'Video HLS/MP4'],
                  ['americas', 'América'],
                  ['europe', 'Europa'],
                  ['asia', 'Asia'],
                  ['own', 'Mis CCTV'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setFilter(k)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                    filter === k
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 max-h-28 overflow-y-auto">
              {filteredCatalog.map((cam) => {
                const pinned = pinnedIds.includes(cam.id);
                return (
                  <button
                    key={cam.id}
                    onClick={() => onTogglePin(cam.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] border cursor-pointer transition ${
                      pinned
                        ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {pinned ? '✓ ' : '+ '}
                    {cam.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
