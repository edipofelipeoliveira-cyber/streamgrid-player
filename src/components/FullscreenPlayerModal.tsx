import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowSquareOut,
  ArrowsOutSimple,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  ClockCounterClockwise,
  ClosedCaptioning,
  CornersOut,
  Gauge,
  Headphones,
  Heart,
  ListBullets,
  Monitor,
  Pause,
  PictureInPicture,
  Play,
  SpeakerHigh,
  Stack,
  X,
} from '@phosphor-icons/react';
import {
  PLAYER_BUFFER_PRESETS,
  PLAYER_ENGINES,
  type GroupedLiveVariant,
  type LiveChannel,
  type PlaybackTarget,
  type PlayerBufferMode,
  type PlayerEngineId,
} from '../types/media';
import { unwrapProxiedUrl } from '../config/proxy';
import {
  isNativeAndroidTvPlayerAvailable,
  launchExternalPlayerUrl,
  launchNativeExoPlayer,
  launchNativeVlcPlayer,
} from '../services/nativePlayer';
import { VideoSurface, type AspectMode, type MediaTrackOption } from './VideoSurface';

interface FullscreenPlayerModalProps {
  target: PlaybackTarget;
  liveChannels?: LiveChannel[];
  channelVariants?: GroupedLiveVariant[];
  previousChannel?: LiveChannel | null;
  bufferMode?: PlayerBufferMode;
  onChangeBufferMode?: (mode: PlayerBufferMode) => void;
  playerEngine?: PlayerEngineId;
  onChangePlayerEngine?: (engine: PlayerEngineId) => void;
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

type ExtraPanelTab = 'quality' | 'audio' | 'subtitles' | 'buffer' | 'engine' | 'video' | null;

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/**
 * Ultra-Clean 2-Layer Bottom-Only Smart TV Cinema Player (Apple TV / YouTube TV / Prime pattern):
 * - ZERO clutter on top of the screen — 100% pure video!
 * - Layer 1 (Default on wake): Clean title, interactive timeline, essential transport (-10s / Play / +10s) and subtle "↓ Mais opções".
 * - Layer 2 (Press ↓ one more time or click "Mais opções"): Smoothly reveals secondary controls & settings
 *   (Quality, Audio Output, Audio Track, Subtitles, Aspect, Speed, Volume, Favorite, PiP, Fullscreen, Live Channels, Exit) at the bottom.
 */
export const FullscreenPlayerModal: React.FC<FullscreenPlayerModalProps> = ({
  target,
  liveChannels = [],
  channelVariants = [],
  previousChannel,
  bufferMode = 'normal',
  onChangeBufferMode,
  playerEngine = 'native_exoplayer',
  onChangePlayerEngine,
  isFavorite,
  onToggleFavorite,
  onSwitchChannel,
  onRecallPrevious,
  onProgress,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playBtnRef = useRef<HTMLButtonElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const firstTrayBtnRef = useRef<HTMLButtonElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);
  const scrubStreakRef = useRef<{ dir: -1 | 1 | 0; count: number; lastTs: number }>({
    dir: 0,
    count: 0,
    lastTs: 0,
  });

  // 2-Layer HUD state: hidden -> Layer 1 (basic HUD + focusable timeline) -> Layer 2 (settings/options tray at bottom)
  const [showHud, setShowHud] = useState(true);
  const [showMoreTray, setShowMoreTray] = useState(false);
  const [activeSubPanel, setActiveSubPanel] = useState<ExtraPanelTab>(null);
  const [showChannelDrawer, setShowChannelDrawer] = useState(false);
  const [seekBadge, setSeekBadge] = useState<string | null>(null);
  const [hasFatalError, setHasFatalError] = useState(false);
  const [timelineFocused, setTimelineFocused] = useState(false);
  const seekTimerRef = useRef<number | null>(null);

  // Playback & Timeline state
  const [isPaused, setIsPaused] = useState(false);
  const [currentTime, setCurrentTime] = useState(target.initialTimeSec || 0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);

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

  const revealHud = useCallback(
    (keepTray = false) => {
      if (hasFatalError) return;
      setShowHud(true);
      const v = videoRef.current;
      if (v && Number.isFinite(v.currentTime)) {
        setCurrentTime(v.currentTime);
        if (Number.isFinite(v.duration) && v.duration > 0) {
          setDuration(v.duration);
        }
      }
      if (!keepTray) {
        // Keep current tray state if already open
      }
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => {
        if (!showChannelDrawer && !showMoreTray && !activeSubPanel && !isScrubbing && !timelineFocused) {
          setShowHud(false);
        }
      }, 4200);
    },
    [hasFatalError, showChannelDrawer, showMoreTray, activeSubPanel, isScrubbing, timelineFocused]
  );

  const flashSeek = useCallback((label: string) => {
    setSeekBadge(label);
    if (seekTimerRef.current) window.clearTimeout(seekTimerRef.current);
    seekTimerRef.current = window.setTimeout(() => setSeekBadge(null), 900);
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
    setActiveSubPanel(null);
    setHasFatalError(false);
    setTimelineFocused(false);
  }, [target.id, target.initialTimeSec]);

  // Enumerate Audio Output devices when supported (HDMI / TV / Speakers / Bluetooth)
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
            label:
              d.label || (d.deviceId === 'default' ? 'Saída padrão do sistema' : `Saída de áudio ${idx + 1}`),
          }));
        if (outputs.length > 0) setAudioOutputs(outputs);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync play/pause listeners with <video>
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onPlay = () => setIsPaused(false);
    const onPause = () => setIsPaused(true);
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    return () => {
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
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
    revealHud();
  }, [flashSeek, revealHud]);

  const seekBy = useCallback(
    (deltaSec: number) => {
      const v = videoRef.current;
      if (!v || !Number.isFinite(v.currentTime)) return;
      const maxDur =
        Number.isFinite(v.duration) && v.duration > 0 ? v.duration : v.currentTime + Math.max(0, deltaSec);
      const next = Math.max(0, Math.min(maxDur, v.currentTime + deltaSec));
      v.currentTime = next;
      setCurrentTime(next);
      flashSeek(deltaSec > 0 ? `+${deltaSec}s` : `${deltaSec}s`);
      revealHud();
    },
    [flashSeek, revealHud]
  );

  const handleScrub = useCallback(
    (nextSec: number) => {
      const v = videoRef.current;
      const clamped = Math.max(0, Math.min(duration > 0 ? duration : nextSec, nextSec));
      setCurrentTime(clamped);
      if (v && Number.isFinite(clamped)) {
        v.currentTime = clamped;
      }
      revealHud();
    },
    [duration, revealHud]
  );

  const scrubFromClientX = useCallback(
    (clientX: number) => {
      const track = timelineRef.current;
      if (!track || !Number.isFinite(duration) || duration <= 0) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      handleScrub(ratio * duration);
    },
    [duration, handleScrub]
  );

  const scrubTimelineWithAcceleration = useCallback(
    (dir: -1 | 1) => {
      const v = videoRef.current;
      const maxDur =
        v && Number.isFinite(v.duration) && v.duration > 0 ? v.duration : duration;
      if (!Number.isFinite(maxDur) || maxDur <= 0) return;
      const nowTs = performance.now();
      const st = scrubStreakRef.current;
      if (st.dir === dir && nowTs - st.lastTs < 420) {
        st.count = Math.min(40, st.count + 1);
      } else {
        st.dir = dir;
        st.count = 1;
      }
      st.lastTs = nowTs;
      const baseStep = st.count > 14 ? 60 : st.count > 6 ? 30 : 10;
      const baseCur = v && Number.isFinite(v.currentTime) ? v.currentTime : currentTime;
      const next = Math.max(0, Math.min(maxDur, baseCur + dir * baseStep));
      handleScrub(next);
      flashSeek(`${dir > 0 ? '⏩' : '⏪'} ${formatClock(next)}`);
    },
    [currentTime, duration, flashSeek, handleScrub]
  );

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
        flashSeek('Saída controlada pelo sistema');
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

  // Progressive 2-Layer TV D-Pad & Keyboard Handling:
  // - Hidden -> Press OK/Down/Up -> reveals minimal Layer 1 player bar
  // - Layer 1 visible -> Press Down -> expands Layer 2 secondary settings tray!
  // - Layer 2 visible -> Press Back (or Up from top of tray) -> collapses back to Layer 1!
  useEffect(() => {
    revealHud();
    const handleTvBack = (ev: Event) => {
      ev.preventDefault();
      if (activeSubPanel) {
        setActiveSubPanel(null);
      } else if (showChannelDrawer) {
        setShowChannelDrawer(false);
      } else if (showMoreTray) {
        setShowMoreTray(false);
      } else if (showHud && !isPaused) {
        setShowHud(false);
      } else {
        onClose();
      }
    };

    const onKey = (e: KeyboardEvent) => {
      const code = e.keyCode || e.which;
      const isDown = e.key === 'ArrowDown' || code === 20;
      const isUp = e.key === 'ArrowUp' || code === 19;
      const isLeft = e.key === 'ArrowLeft' || code === 21;
      const isRight = e.key === 'ArrowRight' || code === 22;
      const isOk = e.key === 'Enter' || code === 23;

      const fullyHidden = !showHud && !showMoreTray && !showChannelDrawer && !activeSubPanel;

      if (e.key === 'f' || e.key === 'F') {
        toggleBrowserFullscreen();
        revealHud();
        return;
      }
      if ((e.key === 'r' || e.key === 'R') && previousChannel && onRecallPrevious) {
        onRecallPrevious();
        revealHud();
        return;
      }
      if (e.key === ' ' || e.key === 'MediaPlayPause') {
        e.preventDefault();
        togglePlayPause();
        return;
      }

      // When HUD is completely hidden:
      if (fullyHidden) {
        if (isLeft && target.mediaType !== 'live') {
          e.preventDefault();
          seekBy(-10);
          return;
        }
        if (isRight && target.mediaType !== 'live') {
          e.preventDefault();
          seekBy(10);
          return;
        }
        if (isUp && target.mediaType === 'live' && liveChannels.length > 1 && onSwitchChannel) {
          e.preventDefault();
          const idx = liveChannels.findIndex((c) => c.id === target.id);
          if (idx >= 0) onSwitchChannel(liveChannels[(idx - 1 + liveChannels.length) % liveChannels.length]);
          revealHud();
          return;
        }
        if (isDown && target.mediaType === 'live' && liveChannels.length > 1 && onSwitchChannel) {
          e.preventDefault();
          const idx = liveChannels.findIndex((c) => c.id === target.id);
          if (idx >= 0) onSwitchChannel(liveChannels[(idx + 1) % liveChannels.length]);
          revealHud();
          return;
        }
        if (isOk || isDown || isUp) {
          e.preventDefault();
          e.stopPropagation();
          revealHud();
          window.requestAnimationFrame(() => {
            playBtnRef.current?.focus({ preventScroll: true });
          });
          return;
        }
      }

      // Layer 1 is open (no tray/drawer) -> Handle interactive D-Pad Timeline Scrubbing!
      if (showHud && !showMoreTray && !showChannelDrawer && !activeSubPanel) {
        const isOnTimeline =
          document.activeElement === timelineRef.current ||
          Boolean(timelineRef.current && document.activeElement && timelineRef.current.contains(document.activeElement));

        if (isOnTimeline) {
          if (isLeft) {
            e.preventDefault();
            e.stopPropagation();
            scrubTimelineWithAcceleration(-1);
            return;
          }
          if (isRight) {
            e.preventDefault();
            e.stopPropagation();
            scrubTimelineWithAcceleration(1);
            return;
          }
          if (isOk) {
            e.preventDefault();
            e.stopPropagation();
            flashSeek(`▶ ${formatClock(currentTime)}`);
            playBtnRef.current?.focus({ preventScroll: true });
            return;
          }
          if (isDown) {
            e.preventDefault();
            e.stopPropagation();
            playBtnRef.current?.focus({ preventScroll: true });
            return;
          }
          if (isUp) {
            e.preventDefault();
            e.stopPropagation();
            setTimelineFocused(false);
            setShowHud(false);
            return;
          }
        }

        // Pressing ↓ from Play row reveals Layer 2 Settings Tray!
        if (isDown) {
          e.preventDefault();
          e.stopPropagation();
          setShowMoreTray(true);
          window.requestAnimationFrame(() => {
            firstTrayBtnRef.current?.focus({ preventScroll: true });
          });
          return;
        }

        // Pressing ↑ from Play row selects the interactive Timeline Scrubber (when seekable), or hides HUD on Live TV!
        if (isUp) {
          e.preventDefault();
          e.stopPropagation();
          if (timelineRef.current && target.mediaType !== 'live' && duration > 10) {
            timelineRef.current.focus({ preventScroll: true });
            setTimelineFocused(true);
            revealHud();
          } else {
            setShowHud(false);
          }
          return;
        }
      }

      // Layer 2 is open (no sub-panel open) -> Pressing ↑ smoothly collapses Layer 2 back to Layer 1 & refocuses Play!
      if (showMoreTray && !activeSubPanel && !showChannelDrawer && isUp) {
        const activeEl = document.activeElement as HTMLElement | null;
        if (!activeEl || trayRef.current?.contains(activeEl)) {
          e.preventDefault();
          e.stopPropagation();
          setShowMoreTray(false);
          window.requestAnimationFrame(() => {
            playBtnRef.current?.focus({ preventScroll: true });
          });
          return;
        }
      }

      revealHud();
    };

    const handleRemoteAction = (ev: Event) => {
      if (target.mediaType !== 'live' || liveChannels.length <= 1 || !onSwitchChannel) return;
      const action = (ev as CustomEvent<{ action?: string }>).detail?.action;
      if (action === 'channelUp') {
        ev.preventDefault();
        const idx = liveChannels.findIndex((c) => c.id === target.id);
        if (idx >= 0) onSwitchChannel(liveChannels[(idx + 1) % liveChannels.length]);
        revealHud();
      } else if (action === 'channelDown') {
        ev.preventDefault();
        const idx = liveChannels.findIndex((c) => c.id === target.id);
        if (idx >= 0) onSwitchChannel(liveChannels[(idx - 1 + liveChannels.length) % liveChannels.length]);
        revealHud();
      }
    };

    window.addEventListener('keydown', onKey, true);
    window.addEventListener('vistuno:tv-back', handleTvBack);
    window.addEventListener('vistuno:remote-action', handleRemoteAction);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('vistuno:tv-back', handleTvBack);
      window.removeEventListener('vistuno:remote-action', handleRemoteAction);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (seekTimerRef.current) window.clearTimeout(seekTimerRef.current);
    };
  }, [
    target.id,
    target.mediaType,
    showHud,
    showMoreTray,
    activeSubPanel,
    showChannelDrawer,
    isPaused,
    previousChannel,
    liveChannels,
    onSwitchChannel,
    onRecallPrevious,
    onClose,
    revealHud,
    seekBy,
    scrubTimelineWithAcceleration,
    flashSeek,
    currentTime,
    duration,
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
      ? '4K'
      : videoRes.height >= 1080
        ? '1080p'
        : videoRes.height >= 720
          ? '720p'
          : videoRes.height > 0
            ? `${videoRes.height}p`
            : null;

  const openExternalPlayer = () => {
    const rawUrl = unwrapProxiedUrl(target.streamUrl || target.fallbackUrl || '');
    if (!rawUrl) return;
    try {
      videoRef.current?.pause();
    } catch {
      // ignore
    }
    launchExternalPlayerUrl(rawUrl, target.title);
    flashSeek('Abrindo no player externo...');
  };

  const toggleSubPanel = (panel: Exclude<ExtraPanelTab, null>) => {
    setActiveSubPanel((prev) => (prev === panel ? null : panel));
  };

  return (
    <div
      ref={containerRef}
      data-tv-scope="modal"
      data-tv-player-capture={!showHud && !showMoreTray && !showChannelDrawer ? 'true' : undefined}
      onMouseMove={() => revealHud()}
      onClick={() => {
        if (activeSubPanel) setActiveSubPanel(null);
        else if (showMoreTray) setShowMoreTray(false);
        else if (showHud) setShowHud(false);
        else revealHud();
      }}
      className="fixed inset-0 z-50 bg-black flex flex-col select-none"
    >
      {/* Center Feedback Badge (Seek / Play / Pause / Audio Output) */}
      {seekBadge && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center">
          <div className="px-5 py-2.5 rounded-full bg-black/85 border border-white/15 font-display text-base sm:text-lg font-bold text-white shadow-xl">
            {seekBadge}
          </div>
        </div>
      )}

      {/* PURE VIDEO SURFACE — Zero top clutter! */}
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
          engine="hls_mpegts"
          bufferMode={bufferMode}
          controls={false}
          hideBuiltInMuteButton={true}
          muted={false}
          videoRefExternal={videoRef}
          onPlaying={() => setHasFatalError(false)}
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
            if (!isScrubbing && (showHud || showMoreTray)) {
              setCurrentTime(sec);
            }
            if (Number.isFinite(dur) && dur > 0 && Math.abs(dur - duration) > 1) {
              setDuration(dur);
            }
            onProgress?.(sec, dur);
          }}
          onFatalError={() => {
            setHasFatalError(true);
            setShowHud(false);
            setShowMoreTray(false);
            setActiveSubPanel(null);
          }}
        />
      </div>

      {/* ===================================================================== */}
      {/* RISING CINEMA GRADIENT + FEATHERED BLUR SCRIM (Animates with Push!)   */}
      {/* Layer 1: Clean bottom gradient only. Layer 2: Soft blur + gradient    */}
      {/* rises smoothly upward in sync with the title & controls push.         */}
      {/* ===================================================================== */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          !hasFatalError && (showHud || showMoreTray)
            ? showMoreTray
              ? 'h-[66vh] opacity-100'
              : 'h-[42vh] opacity-100'
            : 'h-[32vh] opacity-0'
        }`}
        style={{
          background: showMoreTray
            ? 'linear-gradient(0deg, rgba(4,8,15,0.97) 0%, rgba(5,10,18,0.88) 46%, rgba(5,10,18,0.52) 74%, rgba(5,10,18,0) 100%)'
            : 'linear-gradient(0deg, rgba(4,8,15,0.90) 0%, rgba(5,10,18,0.54) 52%, rgba(5,10,18,0) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[56vh] transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          !hasFatalError && showMoreTray
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-10'
        }`}
        style={{
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          maskImage: 'linear-gradient(to top, black 0%, black 48%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to top, black 0%, black 48%, transparent 100%)',
        }}
      />

      {/* ===================================================================== */}
      {/* BOTTOM-ONLY 2-LAYER CINEMA HUD (Zero artifacts on top of screen!)     */}
      {/* ===================================================================== */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute bottom-0 inset-x-0 z-20 px-6 sm:px-10 pb-safe transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          !hasFatalError && (showHud || showMoreTray)
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-5 pointer-events-none'
        }`}
      >
        <div className="pt-8 pb-5 max-w-6xl mx-auto">
          {/* LAYER 1 BLOCK — Smoothly pushes upward when Layer 2 expands below */}
          <div
            className={`space-y-3 transition-transform duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              showMoreTray ? '-translate-y-1.5' : 'translate-y-0'
            }`}
          >
            {/* Title + Compact Live Metadata Row (rises organically with push) */}
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2.5 min-w-0">
                {target.mediaType === 'live' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-accent text-accent-fg text-[10px] font-mono-meta font-bold uppercase tracking-wider shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-fg animate-pulse" />
                    Ao Vivo
                  </span>
                )}
                <h2 className="font-display text-lg sm:text-2xl font-bold text-white truncate tracking-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                  {target.title}
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs text-white/65 font-medium flex-wrap">
                {target.subtitle && <span className="truncate max-w-md">{target.subtitle}</span>}
                {resolutionBadge && (
                  <>
                    {target.subtitle && <span className="text-white/30">·</span>}
                    <span className="font-mono-meta text-white/80">{resolutionBadge}</span>
                  </>
                )}
                <span className="text-white/30">·</span>
                <span className="font-mono-meta text-white/75">
                  Buffer {PLAYER_BUFFER_PRESETS[bufferMode].shortLabel}
                </span>
                {playbackRate !== 1 && target.mediaType !== 'live' && (
                  <>
                    <span className="text-white/30">·</span>
                    <span className="font-mono-meta text-accent">{playbackRate}x</span>
                  </>
                )}
              </div>
            </div>

            {/* Interactive TV D-Pad & Drag Timeline Scrubber (Select with ↑, drag with ←/→ or pointer!) */}
            {canSeekTimeline && (
              <div className="relative pt-3">
                {(timelineFocused || isScrubbing) && safeDuration > 0 && (
                  <div
                    className="pointer-events-none absolute -top-2.5 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-accent text-accent-fg text-[11px] font-mono-meta font-bold shadow-lg whitespace-nowrap"
                    style={{ left: `${Math.max(4, Math.min(96, playedPct))}%` }}
                  >
                    {formatClock(currentTime)}
                    {timelineFocused && !isScrubbing ? ' · ← → arrastar' : ''}
                  </div>
                )}

                <div
                  ref={timelineRef}
                  role="slider"
                  tabIndex={safeDuration > 0 ? 0 : -1}
                  data-focusable={safeDuration > 0 ? 'true' : undefined}
                  aria-label="Barra de progresso do vídeo — use esquerda e direita para arrastar o tempo"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(safeDuration)}
                  aria-valuenow={Math.round(currentTime)}
                  onFocus={() => {
                    setTimelineFocused(true);
                    revealHud();
                  }}
                  onBlur={() => setTimelineFocused(false)}
                  onPointerDown={(e) => {
                    if (safeDuration <= 0) return;
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    setIsScrubbing(true);
                    scrubFromClientX(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (!isScrubbing) return;
                    e.stopPropagation();
                    scrubFromClientX(e.clientX);
                  }}
                  onPointerUp={(e) => {
                    if (!isScrubbing) return;
                    e.stopPropagation();
                    e.currentTarget.releasePointerCapture?.(e.pointerId);
                    setIsScrubbing(false);
                  }}
                  onPointerCancel={() => setIsScrubbing(false)}
                  className={`relative h-6 flex items-center cursor-pointer rounded-full px-0.5 transition-all select-none touch-none ${
                    timelineFocused || isScrubbing ? 'ring-2 ring-accent/70 bg-white/[0.06] px-2' : ''
                  }`}
                >
                  <div className="relative w-full flex items-center">
                    <div
                      className={`w-full rounded-full bg-white/22 overflow-hidden transition-all ${
                        timelineFocused || isScrubbing ? 'h-2' : 'h-1.5'
                      }`}
                    >
                      <div className="h-full bg-white/38" style={{ width: `${bufferedPct}%` }} />
                    </div>
                    <div
                      className={`absolute left-0 rounded-full bg-accent pointer-events-none transition-all ${
                        timelineFocused || isScrubbing ? 'h-2' : 'h-1.5'
                      }`}
                      style={{ width: `${playedPct}%` }}
                    />
                    <div
                      className={`absolute rounded-full bg-accent border-2 border-white/90 pointer-events-none -translate-x-1/2 transition-transform shadow-[0_0_12px_rgb(var(--accent-primary-rgb)/0.65)] ${
                        timelineFocused || isScrubbing ? 'w-4.5 h-4.5 scale-115' : 'w-3.5 h-3.5'
                      }`}
                      style={{ left: `${playedPct}%` }}
                    />
                  </div>
                </div>

                {/* Symmetrical Elapsed (Left) & Total Duration (Right) right below the timeline */}
                <div className="mt-0.5 flex items-center justify-between text-[11px] font-mono-meta text-white/65 tabular-nums">
                  <span>{formatClock(currentTime)}</span>
                  <span>{safeDuration > 0 ? formatClock(safeDuration) : '--:--'}</span>
                </div>
              </div>
            )}

            {/* Layer 1 Essential Transport Bar: Centered Circular -10s / Play / +10s (or CH- / Play / CH+) */}
            <div className="flex flex-col items-center gap-1.5 pt-0.5">
              <div className="flex items-center justify-center gap-3.5">
                {canSeekTimeline ? (
                  <>
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => seekBy(-10)}
                      className="w-11 h-11 rounded-full bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.1] flex flex-col items-center justify-center text-white cursor-pointer transition"
                      title="Voltar 10 segundos"
                    >
                      <ArrowCounterClockwise size={14} weight="bold" />
                      <span className="text-[9px] font-mono-meta font-semibold leading-none mt-0.5">-10s</span>
                    </button>

                    <button
                      ref={playBtnRef}
                      type="button"
                      data-focusable="true"
                      data-tv-autofocus="true"
                      onClick={togglePlayPause}
                      className="w-13 h-13 rounded-full bg-accent text-accent-fg flex items-center justify-center shadow-[0_0_24px_rgb(var(--accent-primary-rgb)/0.45)] hover:brightness-105 cursor-pointer transition"
                      title={isPaused ? 'Reproduzir' : 'Pausar'}
                    >
                      {isPaused ? (
                        <Play size={22} weight="fill" className="ml-0.5" />
                      ) : (
                        <Pause size={22} weight="fill" />
                      )}
                    </button>

                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => seekBy(10)}
                      className="w-11 h-11 rounded-full bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.1] flex flex-col items-center justify-center text-white cursor-pointer transition"
                      title="Avançar 10 segundos"
                    >
                      <ArrowClockwise size={14} weight="bold" />
                      <span className="text-[9px] font-mono-meta font-semibold leading-none mt-0.5">+10s</span>
                    </button>
                  </>
                ) : (
                  <>
                    {onSwitchChannel && liveChannels.length > 1 && (
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={() =>
                          onSwitchChannel(
                            liveChannels[(currentIdx - 1 + liveChannels.length) % liveChannels.length]
                          )
                        }
                        className="inline-flex items-center gap-1 px-3.5 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.1] text-xs font-semibold text-white cursor-pointer transition"
                      >
                        <CaretLeft size={14} weight="bold" />
                        <span>CH-</span>
                      </button>
                    )}

                    <button
                      ref={playBtnRef}
                      type="button"
                      data-focusable="true"
                      data-tv-autofocus="true"
                      onClick={togglePlayPause}
                      className="w-13 h-13 rounded-full bg-accent text-accent-fg flex items-center justify-center shadow-[0_0_24px_rgb(var(--accent-primary-rgb)/0.45)] hover:brightness-105 cursor-pointer transition"
                      title={isPaused ? 'Reproduzir' : 'Pausar'}
                    >
                      {isPaused ? (
                        <Play size={22} weight="fill" className="ml-0.5" />
                      ) : (
                        <Pause size={22} weight="fill" />
                      )}
                    </button>

                    {onSwitchChannel && liveChannels.length > 1 && (
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={() =>
                          onSwitchChannel(liveChannels[(currentIdx + 1) % liveChannels.length])
                        }
                        className="inline-flex items-center gap-1 px-3.5 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.1] text-xs font-semibold text-white cursor-pointer transition"
                      >
                        <span>CH+</span>
                        <CaretRight size={14} weight="bold" />
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* Subtle Centered Layer-2 Push Hint (Press ↓ or click to push settings up) */}
              <button
                type="button"
                data-focusable="true"
                onClick={() => {
                  setShowMoreTray((prev) => {
                    const next = !prev;
                    if (!next) setActiveSubPanel(null);
                    return next;
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-medium text-white/55 hover:text-white transition cursor-pointer"
              >
                <span>{showMoreTray ? 'Ocultar ajustes' : 'Mais opções'}</span>
                {showMoreTray ? (
                  <CaretUp size={12} weight="bold" className="text-accent" />
                ) : (
                  <CaretDown size={12} weight="bold" className="text-accent" />
                )}
              </button>
            </div>
          </div>

          {/* ================================================================= */}
          {/* LAYER 2: ANIMATED GRID PUSH TRAY — Glides up with the blur scrim! */}
          {/* Marked aria-hidden when collapsed so TV spatial nav skips it.     */}
          {/* ================================================================= */}
          <div
            aria-hidden={!showMoreTray}
            className={`grid transition-[grid-template-rows,opacity,transform] duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              showMoreTray
                ? 'grid-rows-[1fr] opacity-100 translate-y-0 mt-3'
                : 'grid-rows-[0fr] opacity-0 translate-y-4 mt-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden">
              <div ref={trayRef} className="pt-2 pb-1 space-y-3">
                {/* Sub-panel Drawer (expands inline directly inside Layer 2 when a pill is clicked) */}
                {showMoreTray && activeSubPanel === 'quality' && (
                  <div className="rounded-2xl bg-surface/80 border border-white/[0.12] p-3.5 space-y-2 max-w-3xl mx-auto">
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span>Qualidade de Vídeo</span>
                      {videoRes.height > 0 && (
                        <span className="font-mono-meta text-white/60">
                          {videoRes.width}×{videoRes.height}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {qualityLevels.length > 1 ? (
                        <>
                          <button
                            type="button"
                            data-focusable="true"
                            onClick={() => setSelectedQuality(-1)}
                            className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                              selectedQuality === -1
                                ? 'bg-accent text-accent-fg font-bold'
                                : 'bg-white/10 text-white hover:bg-white/15'
                            }`}
                          >
                            Automática
                            {activeQualityIdx >= 0 && qualityLevels[activeQualityIdx]
                              ? ` (${qualityLevels[activeQualityIdx].label.split(' ')[0]})`
                              : ''}
                          </button>
                          {qualityLevels.map((lvl) => (
                            <button
                              key={lvl.id}
                              type="button"
                              data-focusable="true"
                              onClick={() => setSelectedQuality(lvl.id)}
                              className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                                selectedQuality === lvl.id
                                  ? 'bg-accent text-accent-fg font-bold'
                                  : 'bg-white/10 text-white hover:bg-white/15'
                              }`}
                            >
                              {lvl.label}
                            </button>
                          ))}
                        </>
                      ) : channelVariants.length > 1 && onSwitchChannel ? (
                        channelVariants.map((v) => {
                          const active = v.channel.id === target.id;
                          return (
                            <button
                              key={v.channel.id}
                              type="button"
                              data-focusable="true"
                              onClick={() => onSwitchChannel(v.channel)}
                              className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                                active
                                  ? 'bg-accent text-accent-fg font-bold'
                                  : 'bg-white/10 text-white hover:bg-white/15'
                              }`}
                            >
                              {v.label}
                            </button>
                          );
                        })
                      ) : (
                        <span className="text-xs text-white/65">
                          {videoRes.height > 0
                            ? `Qualidade fixa da fonte (${videoRes.width}×${videoRes.height}).`
                            : 'Qualidade única fornecida pela lista.'}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {showMoreTray && activeSubPanel === 'audio' && (
                  <div className="rounded-2xl bg-surface/80 border border-white/[0.12] p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 max-w-3xl mx-auto">
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-white flex items-center gap-1.5">
                        <SpeakerHigh size={14} className="text-accent" />
                        Faixa de Áudio
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {audioTracks.length > 1 ? (
                          audioTracks.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              data-focusable="true"
                              onClick={() => setSelectedAudio(t.id)}
                              className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                                selectedAudio === t.id
                                  ? 'bg-accent text-accent-fg font-bold'
                                  : 'bg-white/10 text-white hover:bg-white/15'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))
                        ) : (
                          <span className="text-xs text-white/65">
                            {audioTracks[0]?.label || 'Faixa padrão do vídeo'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Headphones size={14} className="text-accent" />
                        Saída de Áudio
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {audioOutputs.length > 0 ? (
                          audioOutputs.map((dev) => (
                            <button
                              key={dev.deviceId}
                              type="button"
                              data-focusable="true"
                              onClick={() => handleSelectAudioOutput(dev.deviceId)}
                              className={`px-3 py-1.5 rounded-full text-xs font-semibold truncate max-w-[220px] cursor-pointer ${
                                selectedAudioOutput === dev.deviceId
                                  ? 'bg-accent text-accent-fg font-bold'
                                  : 'bg-white/10 text-white hover:bg-white/15'
                              }`}
                            >
                              {dev.label}
                            </button>
                          ))
                        ) : (
                          <span className="text-xs text-white/65">
                            Saída padrão do sistema / TV
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {showMoreTray && activeSubPanel === 'subtitles' && (
                  <div className="rounded-2xl bg-surface/80 border border-white/[0.12] p-3.5 space-y-2 max-w-3xl mx-auto">
                    <p className="text-xs font-bold text-white">Legendas</p>
                    <div className="flex flex-wrap gap-1.5">
                      {subtitleTracks.length > 0 ? (
                        <>
                          <button
                            type="button"
                            data-focusable="true"
                            onClick={() => setSelectedSubtitle(-1)}
                            className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                              selectedSubtitle === -1
                                ? 'bg-accent text-accent-fg font-bold'
                                : 'bg-white/10 text-white hover:bg-white/15'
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
                              className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                                selectedSubtitle === t.id
                                  ? 'bg-accent text-accent-fg font-bold'
                                  : 'bg-white/10 text-white hover:bg-white/15'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </>
                      ) : (
                        <span className="text-xs text-white/65">
                          Nenhuma faixa de legenda embutida neste vídeo.
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {showMoreTray && activeSubPanel === 'buffer' && (
                  <div className="rounded-2xl bg-surface/80 border border-white/[0.12] p-3.5 space-y-2.5 max-w-3xl mx-auto">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Stack size={14} className="text-accent" />
                        Buffer do Player (Antitravamento)
                      </p>
                      <span className="text-[11px] font-mono-meta text-white/65 tabular-nums">
                        {bufferedEnd > currentTime
                          ? `+${Math.round(bufferedEnd - currentTime)}s pré-carregados`
                          : PLAYER_BUFFER_PRESETS[bufferMode].label}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(PLAYER_BUFFER_PRESETS) as PlayerBufferMode[]).map((modeId) => {
                        const preset = PLAYER_BUFFER_PRESETS[modeId];
                        const active = bufferMode === modeId;
                        return (
                          <button
                            key={modeId}
                            type="button"
                            data-focusable="true"
                            onClick={() => {
                              onChangeBufferMode?.(modeId);
                              flashSeek(`Buffer: ${preset.shortLabel}`);
                            }}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                              active
                                ? 'bg-accent text-accent-fg font-bold'
                                : 'bg-white/10 text-white hover:bg-white/15'
                            }`}
                          >
                            {preset.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-white/60 leading-relaxed">
                      {PLAYER_BUFFER_PRESETS[bufferMode].description}
                    </p>
                  </div>
                )}

                {showMoreTray && activeSubPanel === 'engine' && (
                  <div className="rounded-2xl bg-surface/80 border border-white/[0.12] p-3.5 space-y-2.5 max-w-3xl mx-auto">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Monitor size={14} className="text-accent" />
                        Motor de Reprodução (Open Source)
                      </p>
                      <span className="text-[11px] font-mono-meta text-accent">
                        {PLAYER_ENGINES[playerEngine].license}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(PLAYER_ENGINES) as PlayerEngineId[]).map((engId) => {
                        const meta = PLAYER_ENGINES[engId];
                        const active = playerEngine === engId;
                        return (
                          <button
                            key={engId}
                            type="button"
                            data-focusable="true"
                            onClick={() => {
                              onChangePlayerEngine?.(engId);
                              if (isNativeAndroidTvPlayerAvailable()) {
                                try {
                                  videoRef.current?.pause();
                                } catch {
                                  // ignore
                                }
                                const preset = PLAYER_BUFFER_PRESETS[bufferMode] || PLAYER_BUFFER_PRESETS.normal;
                                const playArgs = {
                                  streamUrl: target.streamUrl,
                                  fallbackUrl: target.fallbackUrl,
                                  title: target.title,
                                  subtitle: target.subtitle,
                                  isLive: target.mediaType === 'live',
                                  initialTimeSec: currentTime,
                                  bufferSec: preset.hlsMaxBufferLength,
                                };
                                const ok =
                                  engId === 'vlc'
                                    ? launchNativeVlcPlayer(playArgs)
                                    : launchNativeExoPlayer(playArgs);
                                if (ok) {
                                  onClose();
                                  return;
                                }
                              }
                              flashSeek(`Motor: ${meta.shortLabel}`);
                            }}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                              active
                                ? 'bg-accent text-accent-fg font-bold'
                                : 'bg-white/10 text-white hover:bg-white/15'
                            }`}
                          >
                            {meta.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-white/60 leading-relaxed">
                      {PLAYER_ENGINES[playerEngine].description}
                    </p>
                  </div>
                )}

                {showMoreTray && activeSubPanel === 'video' && (
                  <div className="rounded-2xl bg-surface/80 border border-white/[0.12] p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 max-w-3xl mx-auto">
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-white flex items-center gap-1.5">
                        <CornersOut size={14} className="text-accent" />
                        Proporção da Tela
                      </p>
                      <div className="flex flex-wrap gap-1.5">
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
                            className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                              aspectMode === m.id
                                ? 'bg-accent text-accent-fg font-bold'
                                : 'bg-white/10 text-white hover:bg-white/15'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {target.mediaType !== 'live' && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Gauge size={14} className="text-accent" />
                          Velocidade
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                            <button
                              key={r}
                              type="button"
                              data-focusable="true"
                              onClick={() => setPlaybackRate(r)}
                              className={`px-2.5 py-1.5 rounded-full text-xs font-semibold tabular-nums cursor-pointer ${
                                playbackRate === r
                                  ? 'bg-accent text-accent-fg font-bold'
                                  : 'bg-white/10 text-white hover:bg-white/15'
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

                {/* Layer 2 Sleek Rounded-Full Live-Status Pills */}
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <button
                    ref={firstTrayBtnRef}
                    type="button"
                    tabIndex={showMoreTray ? 0 : -1}
                    data-focusable={showMoreTray ? 'true' : undefined}
                    onClick={() => toggleSubPanel('quality')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border cursor-pointer transition ${
                      activeSubPanel === 'quality'
                        ? 'bg-accent/18 border-accent text-white font-semibold shadow-[0_0_14px_rgb(var(--accent-primary-rgb)/0.3)]'
                        : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/[0.12] text-white/90'
                    }`}
                  >
                    <Monitor size={14} weight="duotone" className="text-white/75" />
                    <span>
                      Qualidade:{' '}
                      <strong className="font-semibold text-white">
                        {selectedQuality >= 0 && qualityLevels[selectedQuality]
                          ? qualityLevels[selectedQuality].label.split(' ')[0]
                          : resolutionBadge || 'Auto'}
                      </strong>
                    </span>
                  </button>

                  <button
                    type="button"
                    tabIndex={showMoreTray ? 0 : -1}
                    data-focusable={showMoreTray ? 'true' : undefined}
                    onClick={() => toggleSubPanel('audio')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border cursor-pointer transition ${
                      activeSubPanel === 'audio'
                        ? 'bg-accent/18 border-accent text-white font-semibold shadow-[0_0_14px_rgb(var(--accent-primary-rgb)/0.3)]'
                        : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/[0.12] text-white/90'
                    }`}
                  >
                    <SpeakerHigh size={14} weight="duotone" className="text-white/75" />
                    <span>
                      Áudio:{' '}
                      <strong className="font-semibold text-white">
                        {audioTracks.find((t) => t.id === selectedAudio)?.label?.slice(0, 12) || 'Original'}
                      </strong>
                    </span>
                  </button>

                  <button
                    type="button"
                    tabIndex={showMoreTray ? 0 : -1}
                    data-focusable={showMoreTray ? 'true' : undefined}
                    onClick={() => toggleSubPanel('subtitles')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border cursor-pointer transition ${
                      activeSubPanel === 'subtitles'
                        ? 'bg-accent/18 border-accent text-white font-semibold shadow-[0_0_14px_rgb(var(--accent-primary-rgb)/0.3)]'
                        : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/[0.12] text-white/90'
                    }`}
                  >
                    <ClosedCaptioning size={14} weight="duotone" className="text-white/75" />
                    <span>
                      Legendas:{' '}
                      <strong className="font-semibold text-white">
                        {selectedSubtitle >= 0
                          ? subtitleTracks.find((t) => t.id === selectedSubtitle)?.label?.slice(0, 10) || 'Ativa'
                          : 'Off'}
                      </strong>
                    </span>
                  </button>

                  <button
                    type="button"
                    tabIndex={showMoreTray ? 0 : -1}
                    data-focusable={showMoreTray ? 'true' : undefined}
                    onClick={() => toggleSubPanel('buffer')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border cursor-pointer transition ${
                      activeSubPanel === 'buffer'
                        ? 'bg-accent/18 border-accent text-white font-semibold shadow-[0_0_14px_rgb(var(--accent-primary-rgb)/0.3)]'
                        : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/[0.12] text-white/90'
                    }`}
                  >
                    <Gauge size={14} weight="duotone" className="text-accent" />
                    <span>
                      Buffer:{' '}
                      <strong className="font-semibold text-white">
                        {PLAYER_BUFFER_PRESETS[bufferMode].shortLabel}
                      </strong>
                    </span>
                  </button>

                  <button
                    type="button"
                    tabIndex={showMoreTray ? 0 : -1}
                    data-focusable={showMoreTray ? 'true' : undefined}
                    onClick={() => toggleSubPanel('engine')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border cursor-pointer transition ${
                      activeSubPanel === 'engine'
                        ? 'bg-accent/18 border-accent text-white font-semibold shadow-[0_0_14px_rgb(var(--accent-primary-rgb)/0.3)]'
                        : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/[0.12] text-white/90'
                    }`}
                  >
                    <Stack size={14} weight="duotone" className="text-white/75" />
                    <span>
                      Motor:{' '}
                      <strong className="font-semibold text-white">
                        {PLAYER_ENGINES[playerEngine].shortLabel}
                      </strong>
                    </span>
                  </button>

                  <button
                    type="button"
                    tabIndex={showMoreTray ? 0 : -1}
                    data-focusable={showMoreTray ? 'true' : undefined}
                    onClick={() => toggleSubPanel('video')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border cursor-pointer transition ${
                      activeSubPanel === 'video'
                        ? 'bg-accent/18 border-accent text-white font-semibold shadow-[0_0_14px_rgb(var(--accent-primary-rgb)/0.3)]'
                        : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/[0.12] text-white/90'
                    }`}
                  >
                    <CornersOut size={14} weight="duotone" className="text-white/75" />
                    <span>
                      Tela:{' '}
                      <strong className="font-semibold text-white">
                        {aspectMode === 'contain' ? 'Ajustar' : aspectMode === 'cover' ? 'Zoom' : 'Esticar'}
                      </strong>
                    </span>
                  </button>

                  {target.mediaType === 'live' && liveChannels.length > 1 && onSwitchChannel && (
                    <button
                      type="button"
                      tabIndex={showMoreTray ? 0 : -1}
                      data-focusable={showMoreTray ? 'true' : undefined}
                      onClick={() => {
                        setActiveSubPanel(null);
                        setShowChannelDrawer((s) => !s);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-medium text-white/90 cursor-pointer transition"
                    >
                      <ListBullets size={14} weight="bold" className="text-white/75" />
                      <span>Guia</span>
                    </button>
                  )}

                  {target.mediaType === 'live' && previousChannel && onRecallPrevious && (
                    <button
                      type="button"
                      tabIndex={showMoreTray ? 0 : -1}
                      data-focusable={showMoreTray ? 'true' : undefined}
                      onClick={onRecallPrevious}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-medium text-white/90 cursor-pointer transition"
                    >
                      <ClockCounterClockwise size={14} className="text-white/75" />
                      <span>Anterior</span>
                    </button>
                  )}

                  <button
                    type="button"
                    tabIndex={showMoreTray ? 0 : -1}
                    data-focusable={showMoreTray ? 'true' : undefined}
                    onClick={onToggleFavorite}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-medium text-white/90 cursor-pointer transition"
                    title="Favoritar"
                  >
                    <Heart
                      size={14}
                      weight={isFavorite ? 'fill' : 'regular'}
                      className={isFavorite ? 'text-live' : 'text-white/75'}
                    />
                    <span className="hidden sm:inline">{isFavorite ? 'Favorito' : 'Favoritar'}</span>
                  </button>

                  <button
                    type="button"
                    tabIndex={showMoreTray ? 0 : -1}
                    data-focusable={showMoreTray ? 'true' : undefined}
                    onClick={openExternalPlayer}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-medium text-white/90 cursor-pointer transition"
                    title="Abrir transmissão em player/aba externa"
                  >
                    <ArrowSquareOut size={14} weight="bold" className="text-white/75" />
                    <span>Externo</span>
                  </button>

                  <button
                    type="button"
                    tabIndex={showMoreTray ? 0 : -1}
                    data-focusable={showMoreTray ? 'true' : undefined}
                    onClick={togglePiP}
                    className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-white/90 cursor-pointer transition"
                    title="Picture-in-Picture"
                  >
                    <PictureInPicture size={15} weight="regular" />
                  </button>

                  <button
                    type="button"
                    tabIndex={showMoreTray ? 0 : -1}
                    data-focusable={showMoreTray ? 'true' : undefined}
                    onClick={toggleBrowserFullscreen}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-white/90 cursor-pointer transition"
                    title="Tela Cheia (F)"
                  >
                    <ArrowsOutSimple size={15} weight="bold" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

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
                  <span
                    className={`text-[11px] font-mono w-7 text-right shrink-0 ${
                      active ? 'text-accent-fg/80' : 'text-muted'
                    }`}
                  >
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
