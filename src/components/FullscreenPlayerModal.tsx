import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowsOutSimple,
  CaretLeft,
  CaretRight,
  ClockCounterClockwise,
  ClosedCaptioning,
  CornersOut,
  Gauge,
  Heart,
  Headphones,
  ListBullets,
  Monitor,
  Pause,
  PictureInPicture,
  Play,
  SlidersHorizontal,
  SpeakerHigh,
  SpeakerSlash,
  X,
} from '@phosphor-icons/react';
import type { GroupedLiveVariant, LiveChannel, PlaybackTarget } from '../types/media';
import { VideoSurface, type AspectMode, type MediaTrackOption } from './VideoSurface';

interface FullscreenPlayerModalProps {
  target: PlaybackTarget;
  liveChannels?: LiveChannel[];
  channelVariants?: GroupedLiveVariant[];
  previousChannel?: LiveChannel | null;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onSwitchChannel?: (ch: LiveChannel) => void;
  onRecallPrevious?: () => void;
  onProgress?: (sec: number, dur: number) => void;
  onClose: () => void;
}

interface AudioOutputDeviceOption {
  deviceId: string;
  label: string;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const FullscreenPlayerModal: React.FC<FullscreenPlayerModalProps> = ({
  target,
  liveChannels = [],
  channelVariants = [],
  previousChannel,
  isFavorite,
  onToggleFavorite,
  onSwitchChannel,
  onRecallPrevious,
  onProgress,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [showChrome, setShowChrome] = useState(true);
  const [showChannelDrawer, setShowChannelDrawer] = useState(false);
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const [seekBadge, setSeekBadge] = useState<string | null>(null);
  const seekTimerRef = useRef<number | null>(null);

  // Playback & Timeline state
  const [isPaused, setIsPaused] = useState(false);
  const [currentTime, setCurrentTime] = useState(target.initialTimeSec || 0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  // Video Quality, Tracks, Aspect, Speed & Audio Output state
  const [aspectMode, setAspectMode] = useState<AspectMode>('contain');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [audioTracks, setAudioTracks] = useState<MediaTrackOption[]>([]);
  const [subtitleTracks, setSubtitleTracks] = useState<MediaTrackOption[]>([]);
  const [qualityLevels, setQualityLevels] = useState<MediaTrackOption[]>([]);
  const [selectedAudio, setSelectedAudio] = useState<number>(0);
  const [selectedSubtitle, setSelectedSubtitle] = useState<number>(-1);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1);
  const [activeQualityIdx, setActiveQualityIdx] = useState<number>(-1);
  const [videoRes, setVideoRes] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputDeviceOption[]>([]);
  const [selectedAudioOutput, setSelectedAudioOutput] = useState<string>('default');

  const hideTimerRef = useRef<number | null>(null);

  const revealChrome = useCallback(() => {
    setShowChrome(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (!showChannelDrawer && !showOptionsMenu && !isScrubbing) setShowChrome(false);
    }, 5000);
  }, [showChannelDrawer, showOptionsMenu, isScrubbing]);

  const flashSeek = useCallback((label: string) => {
    setSeekBadge(label);
    if (seekTimerRef.current) window.clearTimeout(seekTimerRef.current);
    seekTimerRef.current = window.setTimeout(() => setSeekBadge(null), 950);
  }, []);

  // Reset per-stream tracks/timeline when target changes
  useEffect(() => {
    setCurrentTime(target.initialTimeSec || 0);
    setDuration(0);
    setBufferedEnd(0);
    setAudioTracks([]);
    setSubtitleTracks([]);
    setQualityLevels([]);
    setSelectedAudio(0);
    setSelectedSubtitle(-1);
    setSelectedQuality(-1);
    setActiveQualityIdx(-1);
    setVideoRes({ width: 0, height: 0 });
    setIsPaused(false);
  }, [target.id, target.initialTimeSec]);

  // Enumerate Audio Output devices when browser supports setSinkId (Desktop Chrome/Edge/WebView)
  useEffect(() => {
    const canSetSink =
      typeof HTMLMediaElement !== 'undefined' &&
      typeof (HTMLMediaElement.prototype as unknown as { setSinkId?: (id: string) => Promise<void> })
        .setSinkId === 'function';
    if (!canSetSink || !navigator.mediaDevices?.enumerateDevices) return;

    let cancelled = false;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        if (cancelled) return;
        const outputs = devices
          .filter((d) => d.kind === 'audiooutput')
          .map((d, idx) => ({
            deviceId: d.deviceId || 'default',
            label: d.label || (d.deviceId === 'default' ? 'Saída padrão do sistema' : `Saída de áudio ${idx + 1}`),
          }));
        if (outputs.length > 0) setAudioOutputs(outputs);
      })
      .catch(() => {
        // permission/browser restriction
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync play/pause & volume listeners directly with the underlying <video> element
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onPlay = () => setIsPaused(false);
    const onPause = () => setIsPaused(true);
    const onVol = () => {
      setVolume(v.volume);
      setIsMuted(v.muted || v.volume === 0);
    };
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.addEventListener('volumechange', onVol);
    return () => {
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
      v.removeEventListener('volumechange', onVol);
    };
  }, [target.id]);

  const togglePlayPause = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      flashSeek('▶ Reproduzindo');
    } else {
      v.pause();
      flashSeek('⏸ Pausado');
    }
    revealChrome();
  }, [flashSeek, revealChrome]);

  const seekBy = useCallback(
    (deltaSec: number) => {
      const v = videoRef.current;
      if (!v || !Number.isFinite(v.currentTime)) return;
      const maxDur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : v.currentTime + Math.max(0, deltaSec);
      const next = Math.max(0, Math.min(maxDur, v.currentTime + deltaSec));
      v.currentTime = next;
      setCurrentTime(next);
      flashSeek(deltaSec > 0 ? `+${deltaSec}s` : `${deltaSec}s`);
      revealChrome();
    },
    [flashSeek, revealChrome]
  );

  const handleScrub = (nextSec: number) => {
    const v = videoRef.current;
    setCurrentTime(nextSec);
    if (v && Number.isFinite(nextSec)) {
      v.currentTime = nextSec;
    }
    revealChrome();
  };

  const handleVolumeChange = (nextVol: number) => {
    const v = videoRef.current;
    setVolume(nextVol);
    setIsMuted(nextVol === 0);
    if (v) {
      v.volume = nextVol;
      v.muted = nextVol === 0;
    }
    revealChrome();
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    const nextMuted = !v.muted;
    v.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && v.volume === 0) {
      v.volume = 0.7;
      setVolume(0.7);
    }
    revealChrome();
  };

  const handleSelectAudioOutput = async (deviceId: string) => {
    setSelectedAudioOutput(deviceId);
    const v = videoRef.current as
      | (HTMLVideoElement & { setSinkId?: (id: string) => Promise<void> })
      | null;
    if (v?.setSinkId) {
      try {
        await v.setSinkId(deviceId);
        flashSeek('Saída de áudio alterada');
      } catch {
        flashSeek('Saída gerenciada pelo sistema');
      }
    }
  };

  const toggleBrowserFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const togglePiP = async () => {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (videoRef.current && document.pictureInPictureEnabled) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch {
      // ignore unsupported PiP
    }
  };

  useEffect(() => {
    revealChrome();
    const handleTvBack = (ev: Event) => {
      ev.preventDefault();
      if (showOptionsMenu) setShowOptionsMenu(false);
      else if (showChannelDrawer) setShowChannelDrawer(false);
      else onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      const code = e.keyCode || e.which;
      const chromeHidden = !showChrome && !showChannelDrawer && !showOptionsMenu;

      if (e.key === 'f' || e.key === 'F') {
        toggleBrowserFullscreen();
        revealChrome();
      } else if ((e.key === 'r' || e.key === 'R') && previousChannel && onRecallPrevious) {
        onRecallPrevious();
        revealChrome();
      } else if (e.key === ' ' || e.key === 'MediaPlayPause') {
        e.preventDefault();
        togglePlayPause();
      } else if (chromeHidden && (e.key === 'Enter' || code === 23)) {
        e.preventDefault();
        revealChrome();
      } else if (chromeHidden && target.mediaType !== 'live' && (e.key === 'ArrowLeft' || code === 21)) {
        e.preventDefault();
        seekBy(-10);
      } else if (chromeHidden && target.mediaType !== 'live' && (e.key === 'ArrowRight' || code === 22)) {
        e.preventDefault();
        seekBy(10);
      } else if (
        chromeHidden &&
        (e.key === 'ArrowUp' || code === 19) &&
        target.mediaType === 'live' &&
        liveChannels.length > 1 &&
        onSwitchChannel
      ) {
        e.preventDefault();
        const idx = liveChannels.findIndex((c) => c.id === target.id);
        if (idx >= 0) onSwitchChannel(liveChannels[(idx - 1 + liveChannels.length) % liveChannels.length]);
        revealChrome();
      } else if (
        chromeHidden &&
        (e.key === 'ArrowDown' || code === 20) &&
        target.mediaType === 'live' &&
        liveChannels.length > 1 &&
        onSwitchChannel
      ) {
        e.preventDefault();
        const idx = liveChannels.findIndex((c) => c.id === target.id);
        if (idx >= 0) onSwitchChannel(liveChannels[(idx + 1) % liveChannels.length]);
        revealChrome();
      } else if (chromeHidden && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || code === 19 || code === 20)) {
        e.preventDefault();
        revealChrome();
      } else {
        revealChrome();
      }
    };
    const handleRemoteAction = (ev: Event) => {
      if (target.mediaType !== 'live' || liveChannels.length <= 1 || !onSwitchChannel) return;
      const action = (ev as CustomEvent<{ action?: string }>).detail?.action;
      if (action === 'channelUp') {
        ev.preventDefault();
        const idx = liveChannels.findIndex((c) => c.id === target.id);
        if (idx >= 0) onSwitchChannel(liveChannels[(idx + 1) % liveChannels.length]);
        revealChrome();
      } else if (action === 'channelDown') {
        ev.preventDefault();
        const idx = liveChannels.findIndex((c) => c.id === target.id);
        if (idx >= 0) onSwitchChannel(liveChannels[(idx - 1 + liveChannels.length) % liveChannels.length]);
        revealChrome();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('vistuno:tv-back', handleTvBack);
    window.addEventListener('vistuno:remote-action', handleRemoteAction);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('vistuno:tv-back', handleTvBack);
      window.removeEventListener('vistuno:remote-action', handleRemoteAction);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (seekTimerRef.current) window.clearTimeout(seekTimerRef.current);
    };
  }, [
    target.id,
    target.mediaType,
    showChrome,
    showChannelDrawer,
    showOptionsMenu,
    previousChannel,
    liveChannels,
    onSwitchChannel,
    onRecallPrevious,
    onClose,
    revealChrome,
    seekBy,
    togglePlayPause,
    toggleBrowserFullscreen,
  ]);

  const currentIdx = liveChannels.findIndex((c) => c.id === target.id);
  const canSeekTimeline = target.mediaType !== 'live' || (Number.isFinite(duration) && duration > 10);
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const playedPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;
  const bufferedPct = safeDuration > 0 ? Math.min(100, (bufferedEnd / safeDuration) * 100) : 0;
  const resolutionBadge =
    videoRes.height >= 2160
      ? '4K UHD'
      : videoRes.height >= 1080
        ? '1080p'
        : videoRes.height >= 720
          ? '720p'
          : videoRes.height > 0
            ? `${videoRes.height}p`
            : null;

  return (
    <div
      ref={containerRef}
      data-tv-scope="modal"
      data-tv-player-capture={!showChrome && !showChannelDrawer && !showOptionsMenu ? 'true' : undefined}
      onMouseMove={revealChrome}
      onClick={() => {
        if (showOptionsMenu) setShowOptionsMenu(false);
        else revealChrome();
      }}
      className="fixed inset-0 z-50 bg-black flex flex-col select-none"
    >
      {/* Visual feedback badge for TV remote Seek / Play / Pause / Audio Output */}
      {seekBadge && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center">
          <div className="px-6 py-3 rounded-[14px] bg-black/80 backdrop-blur-md border border-white/15 font-display text-lg sm:text-xl font-bold text-ink shadow-2xl">
            {seekBadge}
          </div>
        </div>
      )}

      {/* Top Overlay Header */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute top-0 inset-x-0 z-20 px-4 sm:px-6 pt-safe transition-opacity duration-300 ${
          showChrome || showChannelDrawer || showOptionsMenu ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.88) 0%, transparent 100%)' }}
      >
        <div className="py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              data-focusable="true"
              onClick={onClose}
              className="w-10 h-10 rounded-[10px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink flex items-center justify-center cursor-pointer shrink-0"
              title="Voltar (Esc)"
            >
              <ArrowLeft size={18} weight="bold" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {target.mediaType === 'live' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-live text-[10px] font-bold uppercase tracking-wider text-white shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    Ao Vivo
                  </span>
                )}
                {resolutionBadge && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-white/12 border border-white/15 text-[10px] font-bold font-mono-meta text-accent shrink-0">
                    {resolutionBadge}
                  </span>
                )}
                <h2 className="font-display text-sm sm:text-base font-bold text-ink truncate">
                  {target.title}
                </h2>
              </div>
              {target.subtitle && <p className="text-xs text-muted truncate mt-0.5">{target.subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {target.mediaType === 'live' && previousChannel && onRecallPrevious && (
              <button
                type="button"
                data-focusable="true"
                onClick={onRecallPrevious}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 h-10 rounded-[10px] bg-surface/85 hover:bg-elevated border border-white/10 text-xs font-medium text-ink cursor-pointer"
                title="Voltar ao canal anterior (R)"
              >
                <ClockCounterClockwise size={15} weight="regular" className="text-accent" />
                Anterior
              </button>
            )}

            {target.mediaType === 'live' && liveChannels.length > 1 && onSwitchChannel && (
              <button
                type="button"
                data-focusable="true"
                onClick={() => {
                  setShowOptionsMenu(false);
                  setShowChannelDrawer((s) => !s);
                }}
                className="inline-flex items-center gap-1.5 px-3 h-10 rounded-[10px] bg-surface/85 hover:bg-elevated border border-white/10 text-xs font-medium text-ink cursor-pointer"
              >
                <ListBullets size={16} weight="bold" />
                <span className="hidden sm:inline">Canais</span>
              </button>
            )}

            <button
              type="button"
              data-focusable="true"
              onClick={() => {
                setShowChannelDrawer(false);
                setShowOptionsMenu((s) => !s);
              }}
              className={`inline-flex items-center gap-1.5 px-3 h-10 rounded-[10px] border text-xs font-semibold cursor-pointer ${
                showOptionsMenu
                  ? 'bg-accent text-accent-fg border-transparent font-bold'
                  : 'bg-surface/85 hover:bg-elevated border-white/10 text-ink'
              }`}
              title="Qualidade, Áudio, Saída, Legendas e Proporção"
            >
              <SlidersHorizontal size={17} weight="regular" />
              <span className="hidden md:inline">Ajustes</span>
            </button>

            <button
              type="button"
              data-focusable="true"
              onClick={onToggleFavorite}
              className="w-10 h-10 rounded-[10px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink flex items-center justify-center cursor-pointer"
              title="Favoritar"
            >
              <Heart
                size={18}
                weight={isFavorite ? 'fill' : 'regular'}
                className={isFavorite ? 'text-live' : ''}
              />
            </button>

            <button
              type="button"
              data-focusable="true"
              onClick={togglePiP}
              className="hidden sm:flex w-10 h-10 rounded-[10px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink items-center justify-center cursor-pointer"
              title="Picture-in-Picture"
            >
              <PictureInPicture size={18} weight="regular" />
            </button>

            <button
              type="button"
              data-focusable="true"
              onClick={toggleBrowserFullscreen}
              className="w-10 h-10 rounded-[10px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink flex items-center justify-center cursor-pointer"
              title="Tela Cheia (F)"
            >
              <ArrowsOutSimple size={18} weight="bold" />
            </button>
          </div>
        </div>
      </div>

      {/* Video Surface (controls={false} so our custom Cinema HUD owns timeline & D-Pad cleanly!) */}
      <div className="flex-1 relative">
        <VideoSurface
          src={target.streamUrl}
          fallbackSrc={target.fallbackUrl}
          poster={target.poster}
          isLive={target.mediaType === 'live'}
          initialTimeSec={target.initialTimeSec || 0}
          aspectMode={aspectMode}
          playbackRate={playbackRate}
          selectedAudioTrack={selectedAudio}
          selectedSubtitleTrack={selectedSubtitle}
          selectedQualityLevel={selectedQuality}
          controls={false}
          hideBuiltInMuteButton={true}
          muted={false}
          videoRefExternal={videoRef}
          onTracksChanged={(a, s) => {
            setAudioTracks(a);
            setSubtitleTracks(s);
          }}
          onQualityLevelsChanged={(levels, activeIdx) => {
            setQualityLevels(levels);
            setActiveQualityIdx(activeIdx);
          }}
          onVideoMeta={(meta) => {
            if (meta.width > 0 && meta.height > 0) {
              setVideoRes({ width: meta.width, height: meta.height });
            }
            setBufferedEnd(meta.bufferedEnd);
          }}
          onTimeUpdate={(sec, dur) => {
            if (!isScrubbing) setCurrentTime(sec);
            if (Number.isFinite(dur) && dur > 0) setDuration(dur);
            onProgress?.(sec, dur);
          }}
        />
      </div>

      {/* CUSTOM CINEMA BOTTOM HUD: Interactive Timeline + Seek -10s/+10s + Play/Pause + Volume + Live Zapping */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute bottom-0 inset-x-0 z-20 px-4 sm:px-7 pb-safe transition-opacity duration-300 ${
          showChrome || showOptionsMenu ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        style={{ background: 'linear-gradient(0deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.58) 65%, transparent 100%)' }}
      >
        <div className="pt-8 pb-4 space-y-3">
          {/* Interactive Timeline / Scrubber Bar (VOD or Live DVR) */}
          {canSeekTimeline && (
            <div className="space-y-1.5">
              <div className="relative h-5 flex items-center group/timeline">
                {/* Base Rail */}
                <div className="w-full h-1.5 group-hover/timeline:h-2 rounded-full bg-white/20 overflow-hidden transition-all">
                  {/* Buffered Bar */}
                  <div
                    className="h-full bg-white/35 transition-all"
                    style={{ width: `${bufferedPct}%` }}
                  />
                </div>
                {/* Played Accent Bar */}
                <div
                  className="absolute left-0 h-1.5 group-hover/timeline:h-2 rounded-full bg-accent pointer-events-none transition-all"
                  style={{ width: `${playedPct}%` }}
                />
                {/* Scrubber Thumb Dot */}
                <div
                  className="absolute w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_10px_rgba(0,0,0,0.75)] border-2 border-accent pointer-events-none -translate-x-1/2"
                  style={{ left: `${playedPct}%` }}
                />
                {/* Accessible Range Input (mouse drag + keyboard arrows when focused) */}
                <input
                  type="range"
                  aria-label="Linha do tempo do vídeo"
                  min={0}
                  max={safeDuration || 100}
                  step={1}
                  value={Math.min(safeDuration || 100, currentTime)}
                  disabled={safeDuration <= 0}
                  onMouseDown={() => setIsScrubbing(true)}
                  onMouseUp={() => setIsScrubbing(false)}
                  onTouchStart={() => setIsScrubbing(true)}
                  onTouchEnd={() => setIsScrubbing(false)}
                  onChange={(e) => handleScrub(Number(e.target.value))}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
                />
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono-meta font-semibold text-white/80 tabular-nums">
                <span>{formatClock(currentTime)}</span>
                <span>
                  {safeDuration > 0
                    ? `-${formatClock(Math.max(0, safeDuration - currentTime))} / ${formatClock(safeDuration)}`
                    : 'Carregando duração...'}
                </span>
              </div>
            </div>
          )}

          {/* Main Transport Controls Row */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            {/* Left: Play/Pause, Seek -10s/+10s, Volume */}
            <div className="flex items-center gap-2">
              {canSeekTimeline && (
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => seekBy(-10)}
                  className="inline-flex items-center gap-1 px-3 h-10 rounded-[10px] bg-surface/85 hover:bg-elevated border border-white/12 text-xs font-bold text-ink cursor-pointer"
                  title="Voltar 10 segundos"
                >
                  <ArrowCounterClockwise size={16} weight="bold" />
                  <span>10s</span>
                </button>
              )}

              <button
                type="button"
                data-focusable="true"
                data-tv-autofocus="true"
                onClick={togglePlayPause}
                className="w-11 h-11 rounded-full bg-accent text-accent-fg flex items-center justify-center shadow-lg hover:brightness-105 cursor-pointer"
                title={isPaused ? 'Reproduzir (Espaço)' : 'Pausar (Espaço)'}
              >
                {isPaused ? (
                  <Play size={20} weight="fill" className="ml-0.5" />
                ) : (
                  <Pause size={20} weight="fill" />
                )}
              </button>

              {canSeekTimeline && (
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => seekBy(10)}
                  className="inline-flex items-center gap-1 px-3 h-10 rounded-[10px] bg-surface/85 hover:bg-elevated border border-white/12 text-xs font-bold text-ink cursor-pointer"
                  title="Avançar 10 segundos"
                >
                  <span>10s</span>
                  <ArrowClockwise size={16} weight="bold" />
                </button>
              )}

              {/* Mute + Volume Slider */}
              <div className="flex items-center gap-2 ml-1 pl-2 border-l border-white/15">
                <button
                  type="button"
                  data-focusable="true"
                  onClick={toggleMute}
                  className="w-9 h-9 rounded-[9px] bg-surface/80 hover:bg-elevated border border-white/10 text-ink flex items-center justify-center cursor-pointer"
                  title={isMuted ? 'Ativar som' : 'Silenciar'}
                >
                  {isMuted ? (
                    <SpeakerSlash size={17} weight="fill" className="text-amber-300" />
                  ) : (
                    <SpeakerHigh size={17} weight="fill" className="text-accent" />
                  )}
                </button>
                <input
                  type="range"
                  aria-label="Volume"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  className="hidden sm:block w-24 accent-accent cursor-pointer"
                />
              </div>
            </div>

            {/* Right: Live Channel Zapping + Signal Variants + Quick Settings Trigger */}
            <div className="flex items-center gap-2 flex-wrap">
              {target.mediaType === 'live' && onSwitchChannel && liveChannels.length > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() =>
                      onSwitchChannel(
                        liveChannels[(currentIdx - 1 + liveChannels.length) % liveChannels.length]
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 h-9 rounded-[9px] bg-surface/85 hover:bg-elevated text-xs font-semibold text-ink border border-white/10 cursor-pointer"
                  >
                    <CaretLeft size={14} weight="bold" />
                    <span className="hidden sm:inline">CH-</span>
                  </button>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => onSwitchChannel(liveChannels[(currentIdx + 1) % liveChannels.length])}
                    className="inline-flex items-center gap-1 px-3 h-9 rounded-[9px] bg-surface/85 hover:bg-elevated text-xs font-semibold text-ink border border-white/10 cursor-pointer"
                  >
                    <span className="hidden sm:inline">CH+</span>
                    <CaretRight size={14} weight="bold" />
                  </button>
                </div>
              )}

              {target.mediaType === 'live' && onSwitchChannel && channelVariants.length > 1 && (
                <div className="flex items-center gap-1 bg-surface/90 border border-white/10 p-1 rounded-[9px] overflow-x-auto no-scrollbar max-w-[260px]">
                  {channelVariants.map((v) => {
                    const active = v.channel.id === target.id;
                    return (
                      <button
                        key={v.channel.id}
                        type="button"
                        data-focusable="true"
                        onClick={() => onSwitchChannel(v.channel)}
                        className={`px-2.5 py-1 rounded-[6px] text-[11px] font-semibold cursor-pointer shrink-0 ${
                          active ? 'bg-accent text-accent-fg font-bold' : 'text-muted hover:text-ink'
                        }`}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                data-focusable="true"
                onClick={() => {
                  setShowChannelDrawer(false);
                  setShowOptionsMenu((s) => !s);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[9px] bg-surface/85 hover:bg-elevated border border-white/12 text-xs font-semibold text-ink cursor-pointer"
              >
                <Monitor size={15} weight="duotone" className="text-accent" />
                <span>
                  {selectedQuality >= 0 && qualityLevels[selectedQuality]
                    ? qualityLevels[selectedQuality].label.split(' ')[0]
                    : resolutionBadge || 'Qualidade & Áudio'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Upgraded Player Controls Popover (Quality, Audio Output, Audio Tracks, Subtitles, Aspect, Speed) */}
      {showOptionsMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-16 right-4 sm:right-6 z-30 w-80 max-h-[76vh] overflow-y-auto rounded-[16px] bg-surface/96 backdrop-blur-xl border border-white/14 p-4 shadow-2xl space-y-4"
        >
          <div className="flex items-center justify-between">
            <span className="font-display text-xs font-bold uppercase tracking-wider text-muted">
              Vídeo, Qualidade &amp; Áudio
            </span>
            <button
              type="button"
              data-focusable="true"
              onClick={() => setShowOptionsMenu(false)}
              className="p-1 rounded-[6px] text-muted hover:text-ink cursor-pointer"
            >
              <X size={15} weight="bold" />
            </button>
          </div>

          {/* Video Quality (HLS Adaptive Levels or Native Stream Resolution) */}
          <div>
            <p className="text-xs font-semibold text-ink flex items-center justify-between gap-1.5 mb-2">
              <span className="inline-flex items-center gap-1.5">
                <Monitor size={14} weight="duotone" className="text-accent" />
                Qualidade de Vídeo
              </span>
              {videoRes.height > 0 && (
                <span className="text-[10px] font-mono-meta text-muted">
                  {videoRes.width}×{videoRes.height}
                </span>
              )}
            </p>
            {qualityLevels.length > 1 ? (
              <div className="space-y-1 max-h-32 overflow-y-auto">
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setSelectedQuality(-1)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-[7px] text-xs cursor-pointer ${
                    selectedQuality === -1 ? 'bg-accent text-accent-fg font-bold' : 'bg-elevated text-ink'
                  }`}
                >
                  Automática {activeQualityIdx >= 0 && qualityLevels[activeQualityIdx] ? `(${qualityLevels[activeQualityIdx].label.split(' ')[0]})` : ''}
                </button>
                {qualityLevels.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => setSelectedQuality(lvl.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-[7px] text-xs cursor-pointer ${
                      selectedQuality === lvl.id ? 'bg-accent text-accent-fg font-bold' : 'bg-elevated text-ink'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted bg-elevated/60 rounded-[8px] px-2.5 py-2 border border-white/[0.06]">
                {videoRes.height > 0
                  ? `Qualidade fixa da fonte (${videoRes.width}×${videoRes.height}).`
                  : 'Qualidade única fornecida pela lista.'}
              </p>
            )}
          </div>

          {/* Video Output / Aspect Ratio */}
          <div>
            <p className="text-xs font-semibold text-ink flex items-center gap-1.5 mb-2">
              <CornersOut size={14} weight="regular" className="text-accent" />
              Saída de Vídeo (Proporção)
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'contain' as const, label: 'Ajustar' },
                { id: 'cover' as const, label: 'Zoom' },
                { id: 'fill' as const, label: 'Esticar' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-focusable="true"
                  onClick={() => setAspectMode(m.id)}
                  className={`py-1.5 rounded-[7px] text-xs font-semibold border cursor-pointer ${
                    aspectMode === m.id
                      ? 'bg-accent text-accent-fg border-transparent font-bold'
                      : 'bg-elevated border-white/10 text-ink'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Audio Output Device Selector (HDMI / TV / Bluetooth / Speakers via setSinkId) */}
          <div>
            <p className="text-xs font-semibold text-ink flex items-center gap-1.5 mb-2">
              <Headphones size={14} weight="duotone" className="text-accent" />
              Saída de Áudio (Dispositivo)
            </p>
            {audioOutputs.length > 0 ? (
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {audioOutputs.map((dev) => (
                  <button
                    key={dev.deviceId}
                    type="button"
                    data-focusable="true"
                    onClick={() => handleSelectAudioOutput(dev.deviceId)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-[7px] text-xs truncate cursor-pointer ${
                      selectedAudioOutput === dev.deviceId
                        ? 'bg-accent text-accent-fg font-bold'
                        : 'bg-elevated text-ink'
                    }`}
                  >
                    {dev.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted bg-elevated/60 rounded-[8px] px-2.5 py-2 border border-white/[0.06]">
                Saída padrão do sistema / TV (HDMI ou alto-falante ativo).
              </p>
            )}
          </div>

          {/* Audio Tracks */}
          <div>
            <p className="text-xs font-semibold text-ink flex items-center gap-1.5 mb-2">
              <SpeakerHigh size={14} weight="regular" className="text-accent" />
              Faixa de Áudio
            </p>
            {audioTracks.length > 1 ? (
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {audioTracks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => setSelectedAudio(t.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-[7px] text-xs cursor-pointer ${
                      selectedAudio === t.id ? 'bg-accent text-accent-fg font-bold' : 'bg-elevated text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted bg-elevated/60 rounded-[8px] px-2.5 py-2 border border-white/[0.06]">
                {audioTracks[0]?.label || 'Faixa principal padrão do vídeo'}
              </p>
            )}
          </div>

          {/* Subtitle Tracks */}
          <div>
            <p className="text-xs font-semibold text-ink flex items-center gap-1.5 mb-2">
              <ClosedCaptioning size={14} weight="regular" className="text-accent" />
              Legendas
            </p>
            {subtitleTracks.length > 0 ? (
              <div className="space-y-1 max-h-28 overflow-y-auto">
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setSelectedSubtitle(-1)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-[7px] text-xs cursor-pointer ${
                    selectedSubtitle === -1 ? 'bg-accent text-accent-fg font-bold' : 'bg-elevated text-ink'
                  }`}
                >
                  Desativadas
                </button>
                {subtitleTracks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => setSelectedSubtitle(t.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-[7px] text-xs cursor-pointer ${
                      selectedSubtitle === t.id ? 'bg-accent text-accent-fg font-bold' : 'bg-elevated text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted bg-elevated/60 rounded-[8px] px-2.5 py-2 border border-white/[0.06]">
                Nenhuma faixa de legenda embutida neste stream.
              </p>
            )}
          </div>

          {/* Playback Speed (VOD only) */}
          {target.mediaType !== 'live' && (
            <div>
              <p className="text-xs font-semibold text-ink flex items-center gap-1.5 mb-2">
                <Gauge size={14} weight="regular" className="text-accent" />
                Velocidade
              </p>
              <div className="grid grid-cols-6 gap-1">
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                  <button
                    key={r}
                    type="button"
                    data-focusable="true"
                    onClick={() => setPlaybackRate(r)}
                    className={`py-1.5 rounded-[7px] text-[11px] font-semibold tabular-nums border cursor-pointer ${
                      playbackRate === r
                        ? 'bg-accent text-accent-fg border-transparent font-bold'
                        : 'bg-elevated border-white/10 text-ink'
                    }`}
                  >
                    {r}x
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Slide-out Live Channel Switcher */}
      {showChannelDrawer && target.mediaType === 'live' && onSwitchChannel && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-0 right-0 bottom-0 z-30 w-80 max-w-[88vw] bg-surface border-l border-white/10 flex flex-col pt-safe pb-safe"
        >
          <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
            <span className="font-display text-sm font-bold text-ink">
              Guia Rápido ({liveChannels.length})
            </span>
            <button
              type="button"
              data-focusable="true"
              onClick={() => setShowChannelDrawer(false)}
              className="p-2 rounded-[8px] text-muted hover:text-ink hover:bg-white/10 cursor-pointer"
            >
              <X size={16} weight="bold" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {liveChannels.slice(0, 250).map((ch) => {
              const active = ch.id === target.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  data-focusable="true"
                  onClick={() => onSwitchChannel(ch)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-left transition cursor-pointer ${
                    active ? 'bg-accent text-accent-fg font-bold' : 'hover:bg-elevated text-ink'
                  }`}
                >
                  <span className={`text-[11px] font-mono w-7 text-right shrink-0 ${active ? 'text-accent-fg/80' : 'text-muted'}`}>
                    {ch.num}
                  </span>
                  <span className="text-xs truncate flex-1">{ch.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
