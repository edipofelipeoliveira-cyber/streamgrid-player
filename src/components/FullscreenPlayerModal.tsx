import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowsOutSimple,
  CaretLeft,
  CaretRight,
  ClockCounterClockwise,
  ClosedCaptioning,
  CornersOut,
  Gauge,
  Heart,
  ListBullets,
  PictureInPicture,
  SlidersHorizontal,
  SpeakerHigh,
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

  const [aspectMode, setAspectMode] = useState<AspectMode>('contain');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [audioTracks, setAudioTracks] = useState<MediaTrackOption[]>([]);
  const [subtitleTracks, setSubtitleTracks] = useState<MediaTrackOption[]>([]);
  const [selectedAudio, setSelectedAudio] = useState<number>(0);
  const [selectedSubtitle, setSelectedSubtitle] = useState<number>(-1);

  const hideTimerRef = useRef<number | null>(null);

  const revealChrome = () => {
    setShowChrome(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (!showChannelDrawer && !showOptionsMenu) setShowChrome(false);
    }, 4500);
  };

  const flashSeek = (label: string) => {
    setSeekBadge(label);
    if (seekTimerRef.current) window.clearTimeout(seekTimerRef.current);
    seekTimerRef.current = window.setTimeout(() => setSeekBadge(null), 900);
  };

  useEffect(() => {
    revealChrome();
    const handleTvBack = () => {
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
        const v = videoRef.current;
        if (v) {
          if (v.paused) {
            v.play().catch(() => {});
            flashSeek('Reproduzindo');
          } else {
            v.pause();
            flashSeek('Pausado');
          }
        }
        revealChrome();
      } else if (chromeHidden && (e.key === 'Enter' || code === 23)) {
        e.preventDefault();
        revealChrome();
      } else if (chromeHidden && target.mediaType !== 'live' && (e.key === 'ArrowLeft' || code === 21)) {
        e.preventDefault();
        const v = videoRef.current;
        if (v && Number.isFinite(v.currentTime)) {
          v.currentTime = Math.max(0, v.currentTime - 10);
          flashSeek('-10s');
        }
      } else if (chromeHidden && target.mediaType !== 'live' && (e.key === 'ArrowRight' || code === 22)) {
        e.preventDefault();
        const v = videoRef.current;
        if (v && Number.isFinite(v.currentTime)) {
          v.currentTime = Math.min(v.duration || v.currentTime + 10, v.currentTime + 10);
          flashSeek('+10s');
        }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.id, showChrome, showChannelDrawer, showOptionsMenu, previousChannel]);

  const toggleBrowserFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const togglePiP = async () => {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (videoRef.current && videoRef.current.requestPictureInPicture) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch {
      // ignore if unsupported
    }
  };

  const currentIdx = target.mediaType === 'live' ? liveChannels.findIndex((c) => c.id === target.id) : -1;

  return (
    <div
      ref={containerRef}
      data-tv-scope="modal"
      data-tv-player-capture={!showChrome && !showChannelDrawer && !showOptionsMenu ? 'true' : undefined}
      onMouseMove={revealChrome}
      onTouchStart={revealChrome}
      className="fixed inset-0 z-50 bg-black flex flex-col"
    >
      {seekBadge && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 px-5 py-2.5 rounded-[12px] bg-surface/90 border border-white/15 font-display text-lg font-bold text-ink shadow-2xl pointer-events-none">
          {seekBadge}
        </div>
      )}
      {/* Top Overlay Bar */}
      <div
        className={`absolute top-0 inset-x-0 z-20 pt-safe bg-gradient-to-b from-canvas/95 via-canvas/60 to-transparent transition-opacity duration-300 ${
          showChrome || showChannelDrawer || showOptionsMenu ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              data-focusable="true"
              data-tv-autofocus="true"
              onClick={onClose}
              className="w-10 h-10 rounded-[8px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink flex items-center justify-center shrink-0 cursor-pointer"
              title="Voltar (Esc)"
            >
              <ArrowLeft size={19} weight="bold" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {target.mediaType === 'live' && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] bg-live text-white text-[10px] font-bold uppercase tracking-wider shrink-0">
                    AO VIVO
                  </span>
                )}
                <h2 className="font-display text-sm sm:text-base font-bold text-ink truncate">{target.title}</h2>
              </div>
              {target.subtitle && <p className="text-xs text-muted truncate mt-0.5">{target.subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {target.mediaType === 'live' && previousChannel && onRecallPrevious && (
              <button
                type="button"
                onClick={onRecallPrevious}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-surface/85 hover:bg-elevated border border-white/10 text-xs text-ink cursor-pointer"
                title={`Voltar para ${previousChannel.name} (Tecla R)`}
              >
                <ClockCounterClockwise size={15} weight="regular" />
                <span className="max-w-28 truncate">{previousChannel.name}</span>
              </button>
            )}

            {target.mediaType === 'live' && liveChannels.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowOptionsMenu(false);
                  setShowChannelDrawer((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] text-xs font-semibold border cursor-pointer ${
                  showChannelDrawer
                    ? 'bg-accent text-accent-fg border-transparent font-bold'
                    : 'bg-surface/85 border-white/10 text-ink'
                }`}
              >
                <ListBullets size={16} weight="regular" />
                <span className="hidden sm:inline">Canais</span>
              </button>
            )}

            {/* Player Options: Aspect, Speed, Audio & Subtitles */}
            <button
              type="button"
              onClick={() => {
                setShowChannelDrawer(false);
                setShowOptionsMenu((v) => !v);
              }}
              className={`w-10 h-10 rounded-[8px] border flex items-center justify-center cursor-pointer ${
                showOptionsMenu
                  ? 'bg-accent text-accent-fg border-transparent'
                  : 'bg-surface/85 hover:bg-elevated border-white/10 text-ink'
              }`}
              title="Proporção, velocidade, áudio e legendas"
            >
              <SlidersHorizontal size={18} weight="regular" />
            </button>

            <button
              type="button"
              onClick={onToggleFavorite}
              className="w-10 h-10 rounded-[8px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink flex items-center justify-center cursor-pointer"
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
              onClick={togglePiP}
              className="hidden sm:flex w-10 h-10 rounded-[8px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink items-center justify-center cursor-pointer"
              title="Picture-in-Picture"
            >
              <PictureInPicture size={18} weight="regular" />
            </button>

            <button
              type="button"
              onClick={toggleBrowserFullscreen}
              className="w-10 h-10 rounded-[8px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink flex items-center justify-center cursor-pointer"
              title="Tela Cheia (F)"
            >
              <ArrowsOutSimple size={18} weight="bold" />
            </button>
          </div>
        </div>
      </div>

      {/* Video Surface */}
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
          controls={true}
          muted={false}
          videoRefExternal={videoRef}
          onTracksChanged={(a, s) => {
            setAudioTracks(a);
            setSubtitleTracks(s);
          }}
          onTimeUpdate={onProgress}
        />

        {/* Quick Zapping & Signal Switcher Bar for Live TV */}
        {target.mediaType === 'live' && onSwitchChannel && showChrome && (
          <div className="absolute bottom-20 left-4 sm:left-6 right-4 sm:right-6 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            {liveChannels.length > 1 && (
              <div className="flex items-center gap-2 pointer-events-auto">
                <button
                  type="button"
                  onClick={() =>
                    onSwitchChannel(liveChannels[(currentIdx - 1 + liveChannels.length) % liveChannels.length])
                  }
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-[8px] bg-surface/90 hover:bg-elevated text-xs font-medium text-ink border border-white/10 cursor-pointer"
                >
                  <CaretLeft size={14} weight="bold" />
                  <span className="hidden sm:inline">Canal Anterior</span>
                  <span className="sm:hidden">Ant</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchChannel(liveChannels[(currentIdx + 1) % liveChannels.length])}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-[8px] bg-surface/90 hover:bg-elevated text-xs font-medium text-ink border border-white/10 cursor-pointer"
                >
                  <span className="hidden sm:inline">Próximo Canal</span>
                  <span className="sm:hidden">Próx</span>
                  <CaretRight size={14} weight="bold" />
                </button>
              </div>
            )}

            {channelVariants.length > 1 && (
              <div className="flex items-center gap-1.5 bg-surface/90 border border-white/10 p-1 rounded-[8px] pointer-events-auto overflow-x-auto no-scrollbar max-w-full">
                {channelVariants.map((v) => {
                  const active = v.channel.id === target.id;
                  return (
                    <button
                      key={v.channel.id}
                      type="button"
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
          </div>
        )}
      </div>

      {/* Player Options Popover (Aspect, Speed, Audio Tracks, Subtitles) */}
      {showOptionsMenu && (
        <div className="absolute top-16 right-4 sm:right-6 z-30 w-72 rounded-[10px] bg-surface border border-white/10 p-4 shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-display text-xs font-bold uppercase tracking-wider text-muted">
              Controles do Player
            </span>
            <button
              type="button"
              onClick={() => setShowOptionsMenu(false)}
              className="p-1 rounded-[6px] text-muted hover:text-ink cursor-pointer"
            >
              <X size={14} weight="bold" />
            </button>
          </div>

          {/* Aspect Ratio */}
          <div>
            <p className="text-xs font-semibold text-ink flex items-center gap-1.5 mb-2">
              <CornersOut size={14} weight="regular" className="text-accent" />
              Proporção de imagem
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
                  onClick={() => setAspectMode(m.id)}
                  className={`py-1.5 rounded-[6px] text-xs font-semibold border cursor-pointer ${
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

          {/* Playback Speed (VOD only) */}
          {target.mediaType !== 'live' && (
            <div>
              <p className="text-xs font-semibold text-ink flex items-center gap-1.5 mb-2">
                <Gauge size={14} weight="regular" className="text-accent" />
                Velocidade
              </p>
              <div className="grid grid-cols-5 gap-1">
                {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setPlaybackRate(r)}
                    className={`py-1.5 rounded-[6px] text-[11px] font-semibold tabular-nums border cursor-pointer ${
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

          {/* Audio Tracks (when stream exposes multiple tracks) */}
          {audioTracks.length > 1 && (
            <div>
              <p className="text-xs font-semibold text-ink flex items-center gap-1.5 mb-2">
                <SpeakerHigh size={14} weight="regular" className="text-accent" />
                Faixa de Áudio
              </p>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {audioTracks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedAudio(t.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-[6px] text-xs cursor-pointer ${
                      selectedAudio === t.id ? 'bg-accent text-accent-fg font-bold' : 'bg-elevated text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Subtitle Tracks */}
          {subtitleTracks.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-ink flex items-center gap-1.5 mb-2">
                <ClosedCaptioning size={14} weight="regular" className="text-accent" />
                Legendas
              </p>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                <button
                  type="button"
                  onClick={() => setSelectedSubtitle(-1)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-[6px] text-xs cursor-pointer ${
                    selectedSubtitle === -1 ? 'bg-accent text-accent-fg font-bold' : 'bg-elevated text-ink'
                  }`}
                >
                  Desativadas
                </button>
                {subtitleTracks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedSubtitle(t.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-[6px] text-xs cursor-pointer ${
                      selectedSubtitle === t.id ? 'bg-accent text-accent-fg font-bold' : 'bg-elevated text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Slide-out Live Channel Switcher */}
      {showChannelDrawer && target.mediaType === 'live' && onSwitchChannel && (
        <div className="absolute top-0 right-0 bottom-0 z-30 w-80 max-w-[88vw] bg-surface border-l border-white/10 flex flex-col pt-safe pb-safe">
          <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
            <span className="font-display text-sm font-bold text-ink">
              Guia Rápido ({liveChannels.length})
            </span>
            <button
              type="button"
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
                  onClick={() => onSwitchChannel(ch)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-left transition cursor-pointer ${
                    active ? 'bg-elevated border-l-2 border-accent text-ink' : 'hover:bg-white/5 text-muted'
                  }`}
                >
                  <span className="text-xs font-mono tabular-nums opacity-70 w-7">{ch.num}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink truncate">{ch.name}</p>
                    <p className="text-[11px] text-muted truncate">{ch.categoryName}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
