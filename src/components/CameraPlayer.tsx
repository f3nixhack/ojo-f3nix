import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import type { CameraFeed } from '../types/geoeye';

interface CameraPlayerProps {
  cam: CameraFeed;
  heightClass?: string;
}

function HlsLiveVideo({ cam, heightClass }: { cam: CameraFeed; heightClass: string }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setError(false);

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 10,
      });
      hls.loadSource(cam.stream_url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (data.fatal) {
          setError(true);
          hls.destroy();
        }
      });
      return () => {
        hls.destroy();
      };
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = cam.stream_url;
      video.play().catch(() => {});
    } else {
      setError(true);
    }
  }, [cam.stream_url]);

  if (error && cam.poster_url) {
    return (
      <div className={`relative w-full ${heightClass} bg-black`}>
        <img src={cam.poster_url} alt={cam.name} className="w-full h-full object-cover" />
        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 font-mono text-[9px] text-amber-300">
          SNAPSHOT CCTV
        </span>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass} bg-black`}>
      <video
        ref={videoRef}
        poster={cam.poster_url}
        autoPlay
        muted
        playsInline
        controls
        crossOrigin="anonymous"
        className="w-full h-full object-cover bg-black"
      />
      <span className="pointer-events-none absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-emerald-950/85 border border-emerald-400/45 font-mono text-[9px] text-emerald-300 font-bold">
        CCTV EN VIVO (HLS)
      </span>
    </div>
  );
}

function SnapshotLiveImg({ cam, heightClass }: { cam: CameraFeed; heightClass: string }) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 3500);
    return () => clearInterval(id);
  }, []);

  const sep = cam.stream_url.includes('?') ? '&' : '?';
  const src = `${cam.stream_url}${sep}_t=${tick}`;

  return (
    <div className={`relative w-full ${heightClass} bg-black`}>
      <img src={src} alt={cam.name} className="w-full h-full object-cover bg-black" />
      <span className="pointer-events-none absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-cyan-950/85 border border-cyan-400/45 font-mono text-[9px] text-cyan-200 font-bold">
        CCTV EN VIVO · 3s
      </span>
    </div>
  );
}

export function CameraPlayer({ cam, heightClass = 'h-48' }: CameraPlayerProps) {
  if (cam.stream_type === 'hls') {
    return <HlsLiveVideo cam={cam} heightClass={heightClass} />;
  }

  if (cam.stream_type === 'mp4') {
    return (
      <div className={`relative w-full ${heightClass} bg-black`}>
        <video
          src={cam.stream_url}
          poster={cam.poster_url}
          autoPlay
          muted
          loop
          playsInline
          controls
          className="w-full h-full object-cover bg-black"
        />
        <span className="pointer-events-none absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-sky-950/85 border border-sky-400/45 font-mono text-[9px] text-sky-200 font-bold">
          VIDEO CCTV EN VIVO (MP4)
        </span>
      </div>
    );
  }

  if (cam.stream_type === 'snapshot') {
    return <SnapshotLiveImg cam={cam} heightClass={heightClass} />;
  }

  if (cam.stream_type === 'mjpeg') {
    return (
      <div className={`relative w-full ${heightClass} bg-black`}>
        <img src={cam.stream_url} alt={cam.name} className="w-full h-full object-cover bg-black" />
        <span className="pointer-events-none absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-emerald-950/85 border border-emerald-400/45 font-mono text-[9px] text-emerald-300 font-bold">
          VIDEO EN VIVO (MJPEG)
        </span>
      </div>
    );
  }

  return (
    <iframe
      src={cam.stream_url}
      title={cam.name}
      className={`w-full ${heightClass} bg-black border-0`}
      allow="autoplay; encrypted-media; picture-in-picture"
      allowFullScreen
      referrerPolicy="no-referrer-when-downgrade"
    />
  );
}
