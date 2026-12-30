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
import { unwrapProxiedUrl } from '../config/proxy';
import { PLAYER_BUFFER_PRESETS, type PlayerBufferMode, type PlayerEngineId } from '../types/media';

interface ShakaPlayerLike {
  attach: (el: HTMLMediaElement) => Promise<void>;
  configure: (cfg: Record<string, unknown>) => void;
  load: (uri: string) => Promise<void>;
  destroy: () => Promise<void>;
  getVariantTracks: () => Array<{ id: number; height?: number; bandwidth?: number; active?: boolean; language?: string }>;
  selectVariantTrack: (track: unknown, clearBuffer?: boolean) => void;
  getAudioLanguagesAndRoles: () => Array<{ language: string; role: string }>;
  selectAudioLanguage: (lang: string, role?: string) => void;
  getTextTracks: () => Array<{ id: number; label?: string; language?: string; active?: boolean }>;
  selectTextTrack: (track: unknown) => void;
  setTextTrackVisibility: (visible: boolean) => void;
  addEventListener: (event: string, listener: (ev: unknown) => void) => void;
}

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
  selectedQualityLevel?: number;
  engine?: Exclude<PlayerEngineId, 'external' | 'native_exoplayer'>;
  bufferMode?: PlayerBufferMode;
  hideBuiltInMuteButton?: boolean;
  className?: string;
  compactError?: boolean;
  onTracksChanged?: (audio: MediaTrackOption[], subtitles: MediaTrackOption[]) => void;
  onQualityLevelsChanged?: (levels: MediaTrackOption[], activeLevel: number) => void;
  onVideoMeta?: (meta: { width: number; height: number; bufferedEnd: number }) => void;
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
  selectedQualityLevel = -1,
  engine = 'hls_mpegts',
  bufferMode = 'normal',
  hideBuiltInMuteButton = false,
  className = '',
  compactError = false,
  onTracksChanged,
  onQualityLevelsChanged,
  onVideoMeta,
  onPlaying,
  onEnded,
  onFatalError,
  onTimeUpdate,
  videoRefExternal,
}) => {
  const internalRef = useRef<HTMLVideoElement | null>(null);
  const videoRef = videoRefExternal || internalRef;
  const hlsRef = useRef<Hls | null>(null);
  const shakaRef = useRef<ShakaPlayerLike | null>(null);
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

  // Apply HLS / Shaka buffer preset dynamically without interrupting active playback
  useEffect(() => {
    const preset = PLAYER_BUFFER_PRESETS[bufferMode] || PLAYER_BUFFER_PRESETS.normal;
    const h = hlsRef.current;
    if (h) {
      h.config.maxBufferLength = preset.hlsMaxBufferLength;
      h.config.maxMaxBufferLength = preset.hlsMaxMaxBufferLength;
      h.config.backBufferLength = isLive ? preset.hlsBackBufferLength : Math.max(preset.hlsBackBufferLength, 60);
      h.config.liveSyncDurationCount = preset.hlsLiveSyncCount;
    }
    const sh = shakaRef.current;
    if (sh) {
      try {
        sh.configure({
          streaming: {
            bufferingGoal: preset.hlsMaxBufferLength,
            rebufferingGoal: Math.min(8, Math.max(2, Math.round(preset.hlsMaxBufferLength / 6))),
            bufferBehind: isLive ? preset.hlsBackBufferLength : Math.max(preset.hlsBackBufferLength, 60),
          },
        });
      } catch {
        // ignore
      }
    }
  }, [bufferMode, isLive]);

  useEffect(() => {
    if (hlsRef.current && typeof selectedAudioTrack === 'number' && selectedAudioTrack >= 0) {
      hlsRef.current.audioTrack = selectedAudioTrack;
    } else if (shakaRef.current && typeof selectedAudioTrack === 'number' && selectedAudioTrack >= 0) {
      const langs = shakaRef.current.getAudioLanguagesAndRoles();
      const picked = langs[selectedAudioTrack];
      if (picked) {
        shakaRef.current.selectAudioLanguage(picked.language, picked.role);
      }
    }
  }, [selectedAudioTrack]);

  useEffect(() => {
    if (hlsRef.current && typeof selectedSubtitleTrack === 'number') {
      hlsRef.current.subtitleTrack = selectedSubtitleTrack;
    } else if (shakaRef.current && typeof selectedSubtitleTrack === 'number') {
      if (selectedSubtitleTrack < 0) {
        shakaRef.current.setTextTrackVisibility(false);
      } else {
        const tracks = shakaRef.current.getTextTracks();
        const picked = tracks[selectedSubtitleTrack];
        if (picked) {
          shakaRef.current.selectTextTrack(picked);
          shakaRef.current.setTextTrackVisibility(true);
        }
      }
    } else if (videoRef.current?.textTracks) {
      const tracks = videoRef.current.textTracks;
      for (let i = 0; i < tracks.length; i++) {
        tracks[i].mode = i === selectedSubtitleTrack ? 'showing' : 'disabled';
      }
    }
  }, [selectedSubtitleTrack, videoRef]);

  useEffect(() => {
    if (hlsRef.current && typeof selectedQualityLevel === 'number') {
      hlsRef.current.currentLevel = selectedQualityLevel;
    } else if (shakaRef.current && typeof selectedQualityLevel === 'number') {
      if (selectedQualityLevel < 0) {
        shakaRef.current.configure({ abr: { enabled: true } });
      } else {
        const variants = shakaRef.current.getVariantTracks();
        const picked = variants[selectedQualityLevel];
        if (picked) {
          shakaRef.current.configure({ abr: { enabled: false } });
          shakaRef.current.selectVariantTrack(picked, true);
        }
      }
    }
  }, [selectedQualityLevel]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeUrl) return;

    let hls: Hls | null = null;
    let shakaPlayer: ShakaPlayerLike | null = null;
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
            diag = {
              title: 'Reprodução externa recomendada',
              detail:
                'Por uma limitação do navegador, este vídeo não pôde ser iniciado diretamente nesta janela. Clique em "Rodar em externo" abaixo para assistir agora.',
              directUrl: resolvedDirect,
            };
          } else if (probe.status === 403 || probe.status === 401) {
            diag = {
              title: 'Sinal indisponível no momento',
              detail: 'O servidor da sua lista recusou a reprodução aqui. Tente novamente ou use "Rodar em externo".',
              directUrl: resolvedDirect,
            };
          } else if (probe.status === 404) {
            diag = {
              title: 'Conteúdo temporariamente fora do ar',
              detail: 'Este canal ou episódio não respondeu na sua lista. Tente outra versão ou outro sinal.',
              directUrl: resolvedDirect,
            };
          }
        } catch {
          // keep default
        }
      } else if (usedDirectUpgrade && typeof window !== 'undefined' && window.location.protocol === 'https:') {
        const httpDirect = activeUrl.replace(/^https:\/\//i, 'http://');
        diag = {
          title: 'Reprodução externa recomendada',
          detail:
            'Por uma restrição de segurança do navegador, este vídeo não pode ser reproduzido dentro desta janela. Clique em "Rodar em externo" abaixo para assistir normalmente.',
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
    const isDash = innerUrl.includes('.mpd') || activeUrl.toLowerCase().includes('.mpd');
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
      if (onTracksChanged) {
        const audio: MediaTrackOption[] = (h.audioTracks || []).map((t, idx) => ({
          id: idx,
          label: t.name || t.lang || `Áudio ${idx + 1}`,
        }));
        const subs: MediaTrackOption[] = (h.subtitleTracks || []).map((t, idx) => ({
          id: idx,
          label: t.name || t.lang || `Legenda ${idx + 1}`,
        }));
        onTracksChanged(audio, subs);
      }
      if (onQualityLevelsChanged) {
        const levels: MediaTrackOption[] = (h.levels || []).map((lvl, idx) => {
          const resLabel =
            lvl.height >= 2160
              ? '2160p (4K)'
              : lvl.height >= 1080
                ? '1080p (Full HD)'
                : lvl.height >= 720
                  ? '720p (HD)'
                  : lvl.height > 0
                    ? `${lvl.height}p`
                    : `Nível ${idx + 1}`;
          const mbps = lvl.bitrate ? ` • ${(lvl.bitrate / 1_000_000).toFixed(1)} Mbps` : '';
          return { id: idx, label: `${resLabel}${mbps}` };
        });
        onQualityLevelsChanged(levels, h.currentLevel);
      }
    };

    const bufferPreset = PLAYER_BUFFER_PRESETS[bufferMode] || PLAYER_BUFFER_PRESETS.normal;

    const useShaka = (engine === 'shaka' && (isHls || isDash)) || isDash;

    if (useShaka) {
      (async () => {
        try {
          const shakaMod = (await import('shaka-player')) as unknown as {
            default?: {
              polyfill: { installAll: () => void };
              Player: {
                isBrowserSupported: () => boolean;
                new (): ShakaPlayerLike;
              };
            };
            polyfill?: { installAll: () => void };
            Player?: {
              isBrowserSupported: () => boolean;
              new (): ShakaPlayerLike;
            };
          };
          const shaka = shakaMod.default || shakaMod;
          if (cancelled || !shaka.Player || !shaka.polyfill) return;
          shaka.polyfill.installAll();
          if (!shaka.Player.isBrowserSupported()) {
            video.src = activeUrl;
            video.load();
            startPlayback();
            return;
          }

          const player = new shaka.Player();
          shakaPlayer = player;
          shakaRef.current = player;
          await player.attach(video);
          if (cancelled) {
            await player.destroy();
            return;
          }

          player.configure({
            streaming: {
              bufferingGoal: bufferPreset.hlsMaxBufferLength,
              rebufferingGoal: Math.min(8, Math.max(2, Math.round(bufferPreset.hlsMaxBufferLength / 6))),
              bufferBehind: isLive
                ? bufferPreset.hlsBackBufferLength
                : Math.max(bufferPreset.hlsBackBufferLength, 60),
              lowLatencyMode: isLive && bufferPreset.hlsLowLatency,
              retryParameters: { maxAttempts: 3, baseDelay: 1200, backoffFactor: 2 },
            },
            abr: { enabled: true },
          });

          const emitShakaTracks = () => {
            if (cancelled) return;
            if (onTracksChanged) {
              const audio = player.getAudioLanguagesAndRoles().map((a, idx) => ({
                id: idx,
                label: a.language ? `${a.language.toUpperCase()}${a.role ? ` (${a.role})` : ''}` : `Áudio ${idx + 1}`,
              }));
              const subs = player.getTextTracks().map((t, idx) => ({
                id: idx,
                label: t.label || t.language || `Legenda ${idx + 1}`,
              }));
              onTracksChanged(audio, subs);
            }
            if (onQualityLevelsChanged) {
              const variants = player.getVariantTracks();
              let activeIdx = -1;
              const levels: MediaTrackOption[] = variants.map((v, idx) => {
                if (v.active) activeIdx = idx;
                const h = v.height || 0;
                const resLabel =
                  h >= 2160 ? '2160p (4K)' : h >= 1080 ? '1080p (Full HD)' : h >= 720 ? '720p (HD)' : h > 0 ? `${h}p` : `Nível ${idx + 1}`;
                const mbps = v.bandwidth ? ` • ${(v.bandwidth / 1_000_000).toFixed(1)} Mbps` : '';
                return { id: idx, label: `${resLabel}${mbps}` };
              });
              onQualityLevelsChanged(levels, activeIdx);
            }
          };

          player.addEventListener('trackschanged', emitShakaTracks);
          player.addEventListener('adaptation', emitShakaTracks);
          player.addEventListener('error', () => {
            void diagnoseAndShowError(
              'Falha ao carregar fluxo no Shaka Player.',
              'Tente alternar o motor para HLS.js + MPEG-TS em Mais opções → Motor ou usar "Rodar em externo".'
            );
          });

          await player.load(activeUrl);
          if (cancelled) return;
          setLoading(false);
          setReconnectAttempt(0);
          emitShakaTracks();
          startPlayback();
        } catch {
          if (!cancelled) {
            void diagnoseAndShowError(
              'Não foi possível iniciar o fluxo no Shaka Player.',
              'Tente trocar o motor para HLS.js + MPEG-TS ou abrir no reprodutor externo.'
            );
          }
        }
      })();
    } else if (isHls && Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: isLive && bufferPreset.hlsLowLatency,
        backBufferLength: isLive
          ? bufferPreset.hlsBackBufferLength
          : Math.max(bufferPreset.hlsBackBufferLength, 60),
        maxBufferLength: bufferPreset.hlsMaxBufferLength,
        maxMaxBufferLength: bufferPreset.hlsMaxMaxBufferLength,
        liveSyncDurationCount: bufferPreset.hlsLiveSyncCount,
        maxBufferHole: 0.5,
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

      hls.on(Hls.Events.LEVEL_SWITCHED, () => {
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
        {
          enableWorker: true,
          enableStashBuffer: bufferPreset.tsEnableStash,
          stashInitialSize: bufferPreset.tsStashInitialSize,
          lazyLoadMaxDuration: bufferPreset.tsLazyLoadMaxDuration,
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
      if (!hls && !tsPlayer && !shakaPlayer) {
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

    let lastTimeEmitTs = 0;
    const handleTimeUpdate = () => {
      if (!onTimeUpdate || !video.duration || !Number.isFinite(video.duration)) return;
      const nowTs = performance.now();
      if (nowTs - lastTimeEmitTs < 950) return;
      lastTimeEmitTs = nowTs;
      onTimeUpdate(video.currentTime, video.duration);
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('playing', handlePlaying);
    video.addEventListener('waiting', handleWaiting);
    let lastMetaEmitTs = 0;
    const reportVideoMeta = (force = false) => {
      if (!onVideoMeta) return;
      const nowTs = performance.now();
      if (!force && nowTs - lastMetaEmitTs < 1800) return;
      lastMetaEmitTs = nowTs;
      let bufferedEnd = 0;
      try {
        if (video.buffered && video.buffered.length > 0) {
          bufferedEnd = video.buffered.end(video.buffered.length - 1);
        }
      } catch {
        bufferedEnd = 0;
      }
      onVideoMeta({
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        bufferedEnd,
      });
    };

    const handleProgress = () => reportVideoMeta(false);
    const handleResize = () => reportVideoMeta(true);

    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('ended', handleEnded);
    video.addEventListener('error', handleError);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('progress', handleProgress);
    video.addEventListener('resize', handleResize);
    video.addEventListener('loadedmetadata', handleResize);

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('loadedmetadata', handleResize);
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('ended', handleEnded);
      video.removeEventListener('error', handleError);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('progress', handleProgress);
      video.removeEventListener('resize', handleResize);
      if (hls) {
        hls.destroy();
        hlsRef.current = null;
      }
      if (shakaPlayer) {
        shakaRef.current = null;
        shakaPlayer.destroy().catch(() => {});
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
  }, [activeUrl, retryTick, engine]);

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
          <CircleNotch size={30} weight="bold" className="animate-spin text-accent" />
          {!compactError && (
            <span className="mt-2 text-xs text-ink tabular-nums">
              {reconnectAttempt > 0 ? `Reconectando (${reconnectAttempt}/${BACKOFF_MS.length})...` : 'Carregando stream...'}
            </span>
          )}
        </div>
      )}

      {!controls && !hideBuiltInMuteButton && localMuted && !errorDiag && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (videoRef.current) {
              videoRef.current.muted = false;
              setLocalMuted(false);
            }
          }}
          className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-surface/90 hover:bg-elevated text-xs text-ink border border-white/10 transition cursor-pointer"
          title="Ativar som"
        >
          <SpeakerSlash size={14} weight="fill" className="text-amber-400" />
          <span>Ativar som</span>
        </button>
      )}

      {!controls && !hideBuiltInMuteButton && !localMuted && !errorDiag && !loading && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (videoRef.current) {
              videoRef.current.muted = true;
              setLocalMuted(true);
            }
          }}
          className="absolute bottom-3 right-3 z-10 p-2 rounded-[8px] bg-surface/85 hover:bg-elevated text-ink border border-white/10 opacity-0 hover:opacity-100 focus:opacity-100 transition cursor-pointer"
          title="Silenciar"
        >
          <SpeakerHigh size={15} weight="regular" />
        </button>
      )}

      {errorDiag && (
        <div className="absolute inset-0 z-10 flex flex-col items-center bg-canvas/95 px-5 py-8 pb-16 text-center overflow-y-auto">
          <div className="my-auto w-full max-w-md flex flex-col items-center">
            <WarningCircle size={32} weight="regular" className="text-live mb-2.5 shrink-0" />
            <p className={`text-ink font-semibold leading-snug ${compactError ? 'text-xs' : 'text-base'}`}>
              {errorDiag.title}
            </p>
            {!compactError && (
              <p className="text-[13px] text-muted mt-2 leading-relaxed">{errorDiag.detail}</p>
            )}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {!compactError && errorDiag.directUrl && (
                <a
                  href={errorDiag.directUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-accent text-accent-fg text-xs font-bold hover:brightness-105 transition"
                  title="Rodar em reprodutor/aba externa"
                >
                  <ArrowSquareOut size={15} weight="bold" />
                  Rodar em externo
                </a>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setErrorDiag(null);
                  setLoading(true);
                  setRetryTick((t) => t + 1);
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[8px] text-xs font-semibold transition cursor-pointer ${
                  !compactError && errorDiag.directUrl
                    ? 'bg-elevated hover:bg-elevated/80 border border-white/10 text-ink'
                    : 'bg-accent text-accent-fg font-bold'
                }`}
              >
                <ArrowClockwise size={14} weight="bold" />
                Tentar novamente
              </button>

              {!compactError && errorDiag.directUrl && (
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[8px] bg-elevated hover:bg-elevated/80 border border-white/10 text-xs font-medium text-ink transition cursor-pointer"
                  title="Copiar link direto"
                >
                  {copied ? <Check size={14} weight="bold" className="text-accent" /> : <Copy size={14} weight="regular" />}
                  {copied ? 'Link copiado' : 'Copiar link'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
