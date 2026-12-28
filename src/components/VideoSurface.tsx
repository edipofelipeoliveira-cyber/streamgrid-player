import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import {
  ArrowClockwise,
  ArrowSquareOut,
  Check,
  CircleNotch,
  Copy,
  SpeakerHigh,
  SpeakerSlash,
  WarningCircle,
} from '@phosphor-icons/react';
import { isNativeAndroidApp, unwrapProxiedUrl } from '../config/proxy';

export interface MediaTrackOption {
  id: number;
  label: string;
}

export type AspectMode = 'contain' | 'cover' | 'fill';

interface VideoSurfaceProps {
  src: string;
  fallbackSrc?: string;
  poster?: string;
  muted?: boolean;
  autoPlay?: boolean;
  controls?: boolean;
  isLive?: boolean;
  initialTimeSec?: number;
  aspectMode?: AspectMode;
  playbackRate?: number;
  selectedAudioTrack?: number;
  selectedSubtitleTrack?: number;
  className?: string;
  compactError?: boolean;
  onTracksChanged?: (audio: MediaTrackOption[], subtitles: MediaTrackOption[]) => void;
  onPlaying?: () => void;
  onEnded?: () => void;
  onFatalError?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  videoRefExternal?: React.RefObject<HTMLVideoElement | null>;
}

interface ErrorDiagnostic {
  title: string;
  detail: string;
  directUrl?: string;
}

const BACKOFF_MS = [1500, 3000, 6000];

export const VideoSurface: React.FC<VideoSurfaceProps> = ({
  src,
  fallbackSrc,
  poster,
  muted = false,
  autoPlay = true,
  controls = false,
  isLive = false,
  initialTimeSec = 0,
  aspectMode = 'contain',
  playbackRate = 1,
  selectedAudioTrack,
  selectedSubtitleTrack,
  className = '',
  compactError = false,
  onTracksChanged,
  onPlaying,
  onEnded,
  onFatalError,
  onTimeUpdate,
  videoRefExternal,
}) => {
  const internalRef = useRef<HTMLVideoElement | null>(null);
  const videoRef = videoRefExternal || internalRef;
  const hlsRef = useRef<Hls | null>(null);
  const appliedInitialSeekRef = useRef(false);

  const [activeUrl, setActiveUrl] = useState(src);
  const [usedFallback, setUsedFallback] = useState(false);
  const [usedDirectUpgrade, setUsedDirectUpgrade] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [errorDiag, setErrorDiag] = useState<ErrorDiagnostic | null>(null);
  const [copied, setCopied] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [localMuted, setLocalMuted] = useState(muted);

  useEffect(() => {
    setActiveUrl(src);
    setUsedFallback(false);
    setUsedDirectUpgrade(false);
    setErrorDiag(null);
    setReconnectAttempt(0);
    setLoading(true);
    appliedInitialSeekRef.current = false;
  }, [src]);

  useEffect(() => {
    setLocalMuted(muted);
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted, videoRef]);

  useEffect(() => {
    if (videoRef.current && !isLive) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, isLive, videoRef]);

  useEffect(() => {
    if (hlsRef.current && typeof selectedAudioTrack === 'number' && selectedAudioTrack >= 0) {
      hlsRef.current.audioTrack = selectedAudioTrack;
    }
  }, [selectedAudioTrack]);

  useEffect(() => {
    if (hlsRef.current && typeof selectedSubtitleTrack === 'number') {
      hlsRef.current.subtitleTrack = selectedSubtitleTrack;
    }
  }, [selectedSubtitleTrack]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeUrl) return;

    let hls: Hls | null = null;
    let tsPlayer: mpegts.Player | null = null;
    let reconnectTimer: number | null = null;
    let cancelled = false;
    let attempts = 0;

    setLoading(true);
    setErrorDiag(null);
    setReconnectAttempt(0);

    const directFallbackUrl = unwrapProxiedUrl(activeUrl);

    const diagnoseAndShowError = async (fallbackTitle: string, fallbackDetail: string) => {
      if (cancelled) return;
      if (!usedFallback && fallbackSrc && fallbackSrc !== activeUrl) {
        setUsedFallback(true);
        setActiveUrl(fallbackSrc);
        return;
      }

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

          // Try playing natively inside <video> BEFORE showing an error:
          // - On HTTP hosts (localhost / APK / HTTP domain): load resolvedDirect directly in <video>
          // - On HTTPS hosts (GitHub Pages): attempt direct HTTPS upgrade of resolvedDirect in <video>
          if (!usedDirectUpgrade && resolvedDirect && resolvedDirect !== activeUrl) {
            const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
            const nativeCandidate = isHttpsPage
              ? resolvedDirect.replace(/^http:\/\//i, 'https://')
              : resolvedDirect;
            if (nativeCandidate !== activeUrl) {
              setUsedDirectUpgrade(true);
              setActiveUrl(nativeCandidate);
              return;
            }
          }

          if (
            proxyErr === 'direct_ip_http_unsupported' ||
            proxyErr === 'underscore_hostname_unsupported' ||
            proxyErr === 'cloudflare_origin_530'
          ) {
            const isUnderscore = proxyErr === 'underscore_hostname_unsupported' || /\/\/[^/]*_[^/]*\//.test(resolvedDirect);
            diag = {
              title: isUnderscore
                ? 'Bloqueio do navegador HTTPS (subdomínio com "_" em HTTP)'
                : 'Servidor redirecionou para IP HTTP direto (bloqueio Cloudflare 530)',
              detail: isUnderscore
                ? 'O servidor de mídia redirecionou para um domínio HTTP com "_" (ex.: lati_1_45...), que o Cloudflare Workers rejeita (RFC 1123), e navegadores bloqueiam vídeo HTTP dentro de páginas HTTPS (GitHub Pages). No modo local (npm run dev) ou no APK Android/TV este vídeo toca 100% nativo dentro do VISTUNO.'
                : 'A API carregou o catálogo, mas o vídeo aponta para um IP numérico HTTP sem domínio — o Cloudflare Workers bloqueia IPs diretos (Error 1003). No modo local (npm run dev) ou no APK Android/TV ele toca 100% nativo.',
              directUrl: resolvedDirect,
            };
          } else if (probe.status === 403 || probe.status === 401) {
            diag = {
              title: `Acesso recusado pelo servidor de mídia (HTTP ${probe.status})`,
              detail: 'O provedor pode ter limite de conexões simultâneas atingido ou bloqueio de IP.',
              directUrl: resolvedDirect,
            };
          } else if (probe.status === 404) {
            diag = {
              title: 'Stream não encontrado (HTTP 404)',
              detail: 'Este canal ou vídeo pode estar fora do ar temporariamente. Tente outro sinal ou versão.',
              directUrl: resolvedDirect,
            };
          }
        } catch {
          // keep default
        }
      } else if (usedDirectUpgrade && typeof window !== 'undefined' && window.location.protocol === 'https:') {
        const httpDirect = activeUrl.replace(/^https:\/\//i, 'http://');
        diag = {
          title: 'Vídeo disponível apenas em HTTP (bloqueado pelo navegador em HTTPS)',
          detail:
            'Tentamos carregar o vídeo nativamente em HTTPS direto, mas este servidor só entrega o arquivo em HTTP sem SSL. Navegadores bloqueiam vídeo HTTP dentro de sites HTTPS (Mixed Content). Rodando localmente (http://localhost:5173) ou no APK Android/TV, ele reproduz 100% nativo dentro do player.',
          directUrl: httpDirect,
        };
      }

      if (!cancelled) {
        setLoading(false);
        setReconnectAttempt(0);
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
      if (!isLive) video.playbackRate = playbackRate;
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

    const emitTracks = (h: Hls) => {
      if (!onTracksChanged) return;
      const audio: MediaTrackOption[] = (h.audioTracks || []).map((t, idx) => ({
        id: idx,
        label: t.name || t.lang || `Áudio ${idx + 1}`,
      }));
      const subs: MediaTrackOption[] = (h.subtitleTracks || []).map((t, idx) => ({
        id: idx,
        label: t.name || t.lang || `Legenda ${idx + 1}`,
      }));
      onTracksChanged(audio, subs);
    };

    if (isHls && Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: isLive,
        backBufferLength: isLive ? 30 : 90,
        maxBufferLength: 30,
      });
      hlsRef.current = hls;
      hls.loadSource(activeUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (cancelled) return;
        setLoading(false);
        setReconnectAttempt(0);
        if (hls) emitTracks(hls);
        startPlayback();
      });

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
        if (hls) emitTracks(hls);
      });

      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => {
        if (hls) emitTracks(hls);
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          if (attempts < BACKOFF_MS.length) {
            const delay = BACKOFF_MS[attempts];
            attempts += 1;
            setReconnectAttempt(attempts);
            setLoading(true);
            reconnectTimer = window.setTimeout(() => {
              if (!cancelled && hls) hls.startLoad();
            }, delay);
          } else {
            void diagnoseAndShowError(
              'Não foi possível carregar o fluxo HLS.',
              'Falha de rede/CORS ou redirecionamento bloqueado após 3 tentativas. Tente outro sinal ou abrir no VLC.'
            );
          }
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
        { type: 'mpegts', isLive: true, url: activeUrl },
        { enableWorker: true, lazyLoadMaxDuration: 3 * 60, seekType: 'range' }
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

    const handleLoadedMetadata = () => {
      if (cancelled || appliedInitialSeekRef.current || isLive) return;
      if (initialTimeSec > 5 && Number.isFinite(video.duration) && initialTimeSec < video.duration * 0.95) {
        try {
          video.currentTime = initialTimeSec;
        } catch {
          // ignore if non-seekable
        }
      }
      appliedInitialSeekRef.current = true;
    };

    const handlePlaying = () => {
      if (cancelled) return;
      setLoading(false);
      setReconnectAttempt(0);
      setErrorDiag(null);
      onPlaying?.();
    };

    const handleWaiting = () => {
      if (!cancelled) setLoading(true);
    };

    const handleCanPlay = () => {
      if (!cancelled) setLoading(false);
    };

    const handleEnded = () => {
      if (!cancelled) onEnded?.();
    };

    const handleError = () => {
      if (!hls && !tsPlayer) {
        const mediaCode = video.error?.code;
        if (isMkv || mediaCode === 3 || mediaCode === 4) {
          void diagnoseAndShowError(
            isMkv
              ? 'Arquivo .MKV / codec não suportado pelo navegador.'
              : 'Stream indisponível ou formato incompatível no navegador.',
            'Navegadores web não decodificam alguns arquivos MKV/H.265/AC-3 ou origens com IP HTTP direto. Tente outra versão ou abra no app Android/TV.'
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

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('playing', handlePlaying);
    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('ended', handleEnded);
    video.addEventListener('error', handleError);
    video.addEventListener('timeupdate', handleTimeUpdate);

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('ended', handleEnded);
      video.removeEventListener('error', handleError);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      if (hls) {
        hls.destroy();
        hlsRef.current = null;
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

  const handleCopyLink = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const urlToCopy = errorDiag?.directUrl || unwrapProxiedUrl(activeUrl);
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const objectClass =
    aspectMode === 'cover' ? 'object-cover' : aspectMode === 'fill' ? 'object-fill' : 'object-contain';

  return (
    <div className={`relative w-full h-full bg-black overflow-hidden select-none ${className}`}>
      <video
        ref={videoRef}
        poster={poster}
        muted={localMuted}
        playsInline
        controls={controls}
        className={`w-full h-full ${objectClass} bg-black`}
      />

      {loading && !errorDiag && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 pointer-events-none">
          <CircleNotch size={30} weight="bold" className="animate-spin text-[#25DCC3]" />
          {!compactError && (
            <span className="mt-2 text-xs text-[#F4F7FB] tabular-nums">
              {reconnectAttempt > 0 ? `Reconectando (${reconnectAttempt}/${BACKOFF_MS.length})...` : 'Carregando stream...'}
            </span>
          )}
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
          className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#101827]/90 hover:bg-[#172235] text-xs text-[#F4F7FB] border border-white/10 transition cursor-pointer"
          title="Ativar som"
        >
          <SpeakerSlash size={14} weight="fill" className="text-amber-400" />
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
          className="absolute bottom-3 right-3 z-10 p-2 rounded-[8px] bg-[#101827]/85 hover:bg-[#172235] text-[#F4F7FB] border border-white/10 opacity-0 hover:opacity-100 focus:opacity-100 transition cursor-pointer"
          title="Silenciar"
        >
          <SpeakerHigh size={15} weight="regular" />
        </button>
      )}

      {errorDiag && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#080D16]/95 p-4 text-center overflow-y-auto">
          <WarningCircle size={32} weight="regular" className="text-[#E5484D] mb-2 shrink-0" />
          <p className={`text-[#F4F7FB] font-semibold leading-snug ${compactError ? 'text-xs' : 'text-sm max-w-md'}`}>
            {errorDiag.title}
          </p>
          {!compactError && (
            <p className="text-xs text-[#8996A8] mt-1.5 max-w-md leading-relaxed">{errorDiag.detail}</p>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setErrorDiag(null);
                setLoading(true);
                setRetryTick((t) => t + 1);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-xs font-bold cursor-pointer"
            >
              <ArrowClockwise size={14} weight="bold" />
              Tentar novamente
            </button>

            {!compactError && errorDiag.directUrl && (
              <>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-[#172235] hover:bg-[#1e2d45] border border-white/10 text-xs font-medium text-[#F4F7FB] transition cursor-pointer"
                  title="Copiar link direto para player externo"
                >
                  {copied ? <Check size={14} weight="bold" className="text-[#25DCC3]" /> : <Copy size={14} weight="regular" />}
                  {copied ? 'Link copiado' : 'Copiar link'}
                </button>
                {isNativeAndroidApp() && (
                  <a
                    href={errorDiag.directUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-[#172235] hover:bg-[#1e2d45] border border-white/10 text-xs font-medium text-[#F4F7FB] transition"
                    title="Abrir em player externo"
                  >
                    <ArrowSquareOut size={14} weight="regular" />
                    Abrir externo
                  </a>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
