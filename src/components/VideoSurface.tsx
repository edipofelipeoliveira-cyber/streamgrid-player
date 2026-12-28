import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import { AlertCircle, Check, Copy, ExternalLink, Loader2, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { unwrapProxiedUrl } from '../config/proxy';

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
  onFatalError?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  videoRefExternal?: React.RefObject<HTMLVideoElement | null>;
}

interface ErrorDiagnostic {
  title: string;
  detail: string;
  directUrl?: string;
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
  onFatalError,
  onTimeUpdate,
  videoRefExternal,
}) => {
  const internalRef = useRef<HTMLVideoElement | null>(null);
  const videoRef = videoRefExternal || internalRef;

  const [activeUrl, setActiveUrl] = useState(src);
  const [usedFallback, setUsedFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorDiag, setErrorDiag] = useState<ErrorDiagnostic | null>(null);
  const [copied, setCopied] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [localMuted, setLocalMuted] = useState(muted);

  useEffect(() => {
    setActiveUrl(src);
    setUsedFallback(false);
    setErrorDiag(null);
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
    setErrorDiag(null);

    const directFallbackUrl = unwrapProxiedUrl(activeUrl);

    const diagnoseAndShowError = async (fallbackTitle: string, fallbackDetail: string) => {
      if (cancelled) return;
      if (!usedFallback && fallbackSrc && fallbackSrc !== activeUrl) {
        setUsedFallback(true);
        setActiveUrl(fallbackSrc);
        return;
      }

      // Inspect proxy response when available to explain exact reason (e.g. Cloudflare Error 1003 raw IP redirect)
      let diag: ErrorDiagnostic = {
        title: fallbackTitle,
        detail: fallbackDetail,
        directUrl: directFallbackUrl,
      };

      if (activeUrl.includes('streamgrid-proxy.streamgrid-edipo.workers.dev')) {
        try {
          const probe = await fetch(activeUrl, { method: 'HEAD' });
          const proxyErr = probe.headers.get('X-StreamGrid-Error');
          const resolvedDirect = probe.headers.get('X-StreamGrid-Direct-Url') || directFallbackUrl;
          if (proxyErr === 'direct_ip_http_unsupported' || proxyErr === 'cloudflare_origin_530') {
            diag = {
              title: 'Servidor redirecionou para IP HTTP direto (bloqueio Cloudflare 530)',
              detail:
                'A API carregou o catálogo, mas o vídeo aponta para um IP numérico HTTP sem domínio — o Cloudflare Workers bloqueia IPs diretos (Error 1003). Use o modo local (npm run dev), app Android/TV ou copie o link abaixo para abrir no VLC.',
              directUrl: resolvedDirect,
            };
          } else if (probe.status === 403 || probe.status === 401) {
            diag = {
              title: `Acesso recusado pelo servidor de mídia (HTTP ${probe.status})`,
              detail: 'O provedor pode ter limite de conexões simultâneas atingido ou bloqueio de IP de datacenter.',
              directUrl: resolvedDirect,
            };
          } else if (probe.status === 404) {
            diag = {
              title: 'Stream não encontrado (HTTP 404)',
              detail: 'Este canal ou vídeo pode estar fora do ar temporariamente. Tente outro sinal/versão.',
              directUrl: resolvedDirect,
            };
          }
        } catch {
          // Keep default diagnostic
        }
      }

      if (!cancelled) {
        setLoading(false);
        setErrorDiag(diag);
        onFatalError?.();
      }
    };

    const innerUrl = unwrapProxiedUrl(activeUrl).toLowerCase();
    const isHls = innerUrl.includes('.m3u8') || activeUrl.toLowerCase().includes('.m3u8');
    const isTs = /\.ts(\?|$)/i.test(innerUrl);
    const isMkv = /\.mkv(\?|$)/i.test(innerUrl);

    const startPlayback = () => {
      if (!autoPlay || cancelled) return;
      video.muted = localMuted;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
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
          void diagnoseAndShowError(
            'Não foi possível carregar o fluxo HLS.',
            'Falha de rede/CORS ou redirecionamento bloqueado pelo proxy. Tente outro sinal ou abrir no VLC.'
          );
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls?.recoverMediaError();
        } else {
          void diagnoseAndShowError(
            'Erro ao decodificar stream HLS.',
            'Formato ou codec incompatível com o navegador atual.'
          );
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
        void diagnoseAndShowError(
          'Falha ao carregar fluxo MPEG-TS (.ts).',
          'O servidor pode ter redirecionado para IP direto ou recusado a conexão do proxy.'
        );
      });
    } else {
      video.src = activeUrl;
      video.load();
      startPlayback();
    }

    const handlePlaying = () => {
      if (cancelled) return;
      setLoading(false);
      setErrorDiag(null);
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
        const mediaCode = video.error?.code;
        if (isMkv || mediaCode === 3 || mediaCode === 4) {
          void diagnoseAndShowError(
            isMkv
              ? 'Arquivo .MKV / codec não suportado pelo navegador.'
              : 'Stream indisponível ou formato incompatível no navegador.',
            'Navegadores web não decodificam alguns arquivos MKV/H.265/AC-3 ou origens com IP HTTP direto. Tente outra versão ou copie o link para o VLC.'
          );
        } else {
          void diagnoseAndShowError(
            'Stream indisponível ou bloqueado pelo navegador.',
            'Verifique a conexão, troque o sinal/versão ou copie o link para abrir em um player externo.'
          );
        }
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
      if (hls) hls.destroy();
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

  const handleCopyLink = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const urlToCopy = errorDiag?.directUrl || unwrapProxiedUrl(activeUrl);
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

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

      {loading && !errorDiag && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 pointer-events-none">
          <Loader2 className="w-8 h-8 animate-spin accent-text" />
          {!compactError && <span className="mt-2 text-xs text-slate-300">Carregando stream...</span>}
        </div>
      )}

      {!controls && localMuted && !errorDiag && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (videoRef.current) {
              videoRef.current.muted = false;
              setLocalMuted(false);
            }
          }}
          className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/75 hover:bg-black/90 text-xs text-slate-100 border border-white/15 backdrop-blur-sm transition cursor-pointer"
          title="Ativar som"
        >
          <VolumeX className="w-3.5 h-3.5 text-amber-400" />
          <span>Ativar som</span>
        </button>
      )}

      {!controls && !localMuted && !errorDiag && !loading && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (videoRef.current) {
              videoRef.current.muted = true;
              setLocalMuted(true);
            }
          }}
          className="absolute bottom-3 right-3 z-10 p-1.5 rounded-xl bg-black/60 hover:bg-black/85 text-slate-200 border border-white/10 opacity-0 hover:opacity-100 focus:opacity-100 transition cursor-pointer"
          title="Silenciar"
        >
          <Volume2 className="w-4 h-4" />
        </button>
      )}

      {errorDiag && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface-950/92 backdrop-blur-md p-4 text-center overflow-y-auto">
          <AlertCircle className="w-8 h-8 text-rose-400 mb-2 shrink-0" />
          <p className={`text-white font-semibold leading-snug ${compactError ? 'text-xs' : 'text-sm max-w-md'}`}>
            {errorDiag.title}
          </p>
          {!compactError && (
            <p className="text-[11px] sm:text-xs text-slate-300/90 mt-1.5 max-w-md leading-relaxed">
              {errorDiag.detail}
            </p>
          )}
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setErrorDiag(null);
                setLoading(true);
                setRetryTick((t) => t + 1);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-semibold hover:brightness-110 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tentar novamente
            </button>

            {!compactError && errorDiag.directUrl && (
              <>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white transition cursor-pointer"
                  title="Copiar link direto para abrir no VLC / MX Player"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Link copiado!' : 'Copiar p/ VLC'}
                </button>
                <a
                  href={errorDiag.directUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white transition"
                  title="Abrir URL do stream em nova aba"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir
                </a>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
