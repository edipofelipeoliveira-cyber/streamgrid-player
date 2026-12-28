import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import { AlertCircle, Loader2, RefreshCw, Volume2, VolumeX } from 'lucide-react';

interface VideoSurfaceProps {
  src: string;
  fallbackSrc?: string;
  poster?: string;
  muted?: boolean;
  autoPlay?: boolean;
  controls?: boolean;
  isLive?: boolean;
  className?: string;
  compactError?: boolean;
  onPlaying?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  videoRefExternal?: React.RefObject<HTMLVideoElement | null>;
}

export const VideoSurface: React.FC<VideoSurfaceProps> = ({
  src,
  fallbackSrc,
  poster,
  muted = false,
  autoPlay = true,
  controls = false,
  isLive = false,
  className = '',
  compactError = false,
  onPlaying,
  onTimeUpdate,
  videoRefExternal,
}) => {
  const internalRef = useRef<HTMLVideoElement | null>(null);
  const videoRef = videoRefExternal || internalRef;

  const [activeUrl, setActiveUrl] = useState(src);
  const [usedFallback, setUsedFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [localMuted, setLocalMuted] = useState(muted);

  useEffect(() => {
    setActiveUrl(src);
    setUsedFallback(false);
    setErrorMsg(null);
    setLoading(true);
  }, [src]);

  useEffect(() => {
    setLocalMuted(muted);
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted, videoRef]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeUrl) return;

    let hls: Hls | null = null;
    let tsPlayer: mpegts.Player | null = null;
    let cancelled = false;

    setLoading(true);
    setErrorMsg(null);

    const tryFallbackOrError = (message: string) => {
      if (cancelled) return;
      if (!usedFallback && fallbackSrc && fallbackSrc !== activeUrl) {
        setUsedFallback(true);
        setActiveUrl(fallbackSrc);
        return;
      }
      setLoading(false);
      setErrorMsg(message);
    };

    const lower = activeUrl.toLowerCase();
    const isHls = lower.includes('.m3u8') || lower.includes('m3u8');
    const isTs = lower.endsWith('.ts') || lower.includes('.ts?');

    const startPlayback = () => {
      if (!autoPlay || cancelled) return;
      video.muted = localMuted;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Autoplay with audio may be blocked by browser; retry muted
          if (!cancelled && !video.muted) {
            video.muted = true;
            setLocalMuted(true);
            video.play().catch(() => {});
          }
        });
      }
    };

    if (isHls && Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: isLive,
        backBufferLength: isLive ? 30 : 90,
        maxBufferLength: 30,
      });
      hls.loadSource(activeUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (cancelled) return;
        setLoading(false);
        startPlayback();
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          tryFallbackOrError('Erro de rede/CORS ao carregar stream HLS.');
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls?.recoverMediaError();
        } else {
          tryFallbackOrError('Não foi possível reproduzir este stream HLS.');
        }
      });
    } else if (isTs && mpegts.isSupported()) {
      tsPlayer = mpegts.createPlayer(
        {
          type: 'mpegts',
          isLive: true,
          url: activeUrl,
        },
        {
          enableWorker: true,
          lazyLoadMaxDuration: 3 * 60,
          seekType: 'range',
        }
      );
      tsPlayer.attachMediaElement(video);
      tsPlayer.load();
      startPlayback();

      tsPlayer.on(mpegts.Events.ERROR, () => {
        tryFallbackOrError('Falha ao carregar fluxo MPEG-TS (verifique CORS/HTTPS).');
      });
    } else {
      video.src = activeUrl;
      video.load();
      startPlayback();
    }

    const handlePlaying = () => {
      if (cancelled) return;
      setLoading(false);
      setErrorMsg(null);
      onPlaying?.();
    };

    const handleWaiting = () => {
      if (!cancelled) setLoading(true);
    };

    const handleCanPlay = () => {
      if (!cancelled) setLoading(false);
    };

    const handleError = () => {
      if (!hls && !tsPlayer) {
        tryFallbackOrError('Stream indisponível ou bloqueado pelo navegador (CORS / codec).');
      }
    };

    const handleTimeUpdate = () => {
      if (onTimeUpdate && video.duration && Number.isFinite(video.duration)) {
        onTimeUpdate(video.currentTime, video.duration);
      }
    };

    video.addEventListener('playing', handlePlaying);
    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('error', handleError);
    video.addEventListener('timeupdate', handleTimeUpdate);

    return () => {
      cancelled = true;
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('error', handleError);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      if (hls) {
        hls.destroy();
      }
      if (tsPlayer) {
        try {
          tsPlayer.pause();
          tsPlayer.unload();
          tsPlayer.detachMediaElement();
          tsPlayer.destroy();
        } catch {
          // ignore
        }
      }
      video.removeAttribute('src');
      video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUrl, retryTick]);

  return (
    <div className={`relative w-full h-full bg-black overflow-hidden select-none ${className}`}>
      <video
        ref={videoRef}
        poster={poster}
        muted={localMuted}
        playsInline
        controls={controls}
        className="w-full h-full object-contain bg-black"
      />

      {loading && !errorMsg && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 pointer-events-none">
          <Loader2 className="w-8 h-8 animate-spin accent-text" />
          {!compactError && <span className="mt-2 text-xs text-slate-300">Carregando stream...</span>}
        </div>
      )}

      {!controls && localMuted && !errorMsg && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (videoRef.current) {
              videoRef.current.muted = false;
              setLocalMuted(false);
            }
          }}
          className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/75 hover:bg-black/90 text-xs text-slate-100 border border-white/15 backdrop-blur-sm transition"
          title="Ativar som"
        >
          <VolumeX className="w-3.5 h-3.5 text-amber-400" />
          <span>Ativar som</span>
        </button>
      )}

      {!controls && !localMuted && !errorMsg && !loading && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (videoRef.current) {
              videoRef.current.muted = true;
              setLocalMuted(true);
            }
          }}
          className="absolute bottom-3 right-3 z-10 p-1.5 rounded-lg bg-black/60 hover:bg-black/85 text-slate-200 border border-white/10 opacity-0 hover:opacity-100 focus:opacity-100 transition"
          title="Silenciar"
        >
          <Volume2 className="w-4 h-4" />
        </button>
      )}

      {errorMsg && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0d1320]/95 p-4 text-center">
          <AlertCircle className="w-8 h-8 text-rose-400 mb-2 shrink-0" />
          <p className={`text-slate-200 font-medium ${compactError ? 'text-xs' : 'text-sm max-w-md'}`}>{errorMsg}</p>
          {!compactError && (
            <p className="text-xs text-slate-400 mt-1 max-w-md">
              Dica: em sites HTTPS, streams HTTP sem CORS podem ser bloqueados pelo navegador. Use uma URL HTTPS ou configure um proxy na lista.
            </p>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setErrorMsg(null);
              setLoading(true);
              setRetryTick((t) => t + 1);
            }}
            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-medium hover:brightness-110 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tentar novamente
          </button>
        </div>
      )}
    </div>
  );
};
