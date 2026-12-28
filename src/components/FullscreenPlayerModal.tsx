import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Heart,
  History,
  ListVideo,
  Maximize,
  PictureInPicture2,
  X,
} from 'lucide-react';
import type { GroupedLiveVariant, LiveChannel, PlaybackTarget } from '../types/media';
import { VideoSurface } from './VideoSurface';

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
  const hideTimerRef = useRef<number | null>(null);

  const revealChrome = () => {
    setShowChrome(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (!showChannelDrawer) setShowChrome(false);
    }, 4500);
  };

  useEffect(() => {
    revealChrome();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showChannelDrawer) setShowChannelDrawer(false);
        else onClose();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleBrowserFullscreen();
      } else if ((e.key === 'r' || e.key === 'R') && previousChannel && onRecallPrevious) {
        onRecallPrevious();
      } else if (e.key === 'ArrowUp' && target.mediaType === 'live' && liveChannels.length > 1 && onSwitchChannel) {
        const idx = liveChannels.findIndex((c) => c.id === target.id);
        if (idx >= 0) {
          onSwitchChannel(liveChannels[(idx - 1 + liveChannels.length) % liveChannels.length]);
        }
      } else if (e.key === 'ArrowDown' && target.mediaType === 'live' && liveChannels.length > 1 && onSwitchChannel) {
        const idx = liveChannels.findIndex((c) => c.id === target.id);
        if (idx >= 0) {
          onSwitchChannel(liveChannels[(idx + 1) % liveChannels.length]);
        }
      }
      revealChrome();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.id, showChannelDrawer, previousChannel]);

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
      onMouseMove={revealChrome}
      onTouchStart={revealChrome}
      className="fixed inset-0 z-50 bg-black flex flex-col"
    >
      {/* Top Overlay Bar (safe-area aware for mobile notches) */}
      <div
        className={`absolute top-0 inset-x-0 z-20 pt-safe bg-gradient-to-b from-black/90 via-black/55 to-transparent transition-opacity duration-300 ${
          showChrome || showChannelDrawer ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-5 py-3.5 sm:py-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer"
              title="Voltar (Esc)"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {target.mediaType === 'live' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-600 text-white shrink-0">
                    AO VIVO
                  </span>
                )}
                <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">{target.title}</h2>
              </div>
              {target.subtitle && <p className="text-[11px] sm:text-xs text-slate-300 truncate">{target.subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {target.mediaType === 'live' && previousChannel && onRecallPrevious && (
              <button
                type="button"
                onClick={onRecallPrevious}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-xs text-white transition cursor-pointer"
                title={`Voltar para ${previousChannel.name} (Tecla R)`}
              >
                <History className="w-4 h-4" />
                <span className="max-w-28 truncate">{previousChannel.name}</span>
              </button>
            )}

            {target.mediaType === 'live' && liveChannels.length > 0 && (
              <button
                type="button"
                onClick={() => setShowChannelDrawer((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold backdrop-blur-md transition cursor-pointer ${
                  showChannelDrawer ? 'accent-bg text-white' : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <ListVideo className="w-4 h-4" />
                <span className="hidden sm:inline">Canais</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleFavorite}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white flex items-center justify-center transition cursor-pointer"
              title="Favoritar"
            >
              <Heart className={`w-4 h-4 sm:w-5 sm:h-5 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>

            <button
              type="button"
              onClick={togglePiP}
              className="hidden sm:flex w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white items-center justify-center transition cursor-pointer"
              title="Picture-in-Picture"
            >
              <PictureInPicture2 className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={toggleBrowserFullscreen}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white flex items-center justify-center transition cursor-pointer"
              title="Tela Cheia (F)"
            >
              <Maximize className="w-4 h-4 sm:w-5 sm:h-5" />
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
          controls={true}
          muted={false}
          videoRefExternal={videoRef}
          onTimeUpdate={onProgress}
        />

        {/* Quick Zapping & Signal Switcher Bar for Live TV */}
        {target.mediaType === 'live' && onSwitchChannel && showChrome && (
          <div className="absolute bottom-20 left-3.5 sm:left-5 right-3.5 sm:right-5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            {liveChannels.length > 1 && (
              <div className="flex items-center gap-2 pointer-events-auto">
                <button
                  type="button"
                  onClick={() =>
                    onSwitchChannel(liveChannels[(currentIdx - 1 + liveChannels.length) % liveChannels.length])
                  }
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-black/75 hover:bg-black/90 backdrop-blur-md text-xs font-medium text-white border border-white/15 active:scale-95 transition cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Canal Anterior</span>
                  <span className="sm:hidden">Ant</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchChannel(liveChannels[(currentIdx + 1) % liveChannels.length])}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-black/75 hover:bg-black/90 backdrop-blur-md text-xs font-medium text-white border border-white/15 active:scale-95 transition cursor-pointer"
                >
                  <span className="hidden sm:inline">Próximo Canal</span>
                  <span className="sm:hidden">Próx</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {channelVariants.length > 1 && (
              <div className="flex items-center gap-1.5 bg-black/75 backdrop-blur-md border border-white/15 p-1 rounded-xl pointer-events-auto overflow-x-auto no-scrollbar max-w-full">
                {channelVariants.map((v) => {
                  const active = v.channel.id === target.id;
                  return (
                    <button
                      key={v.channel.id}
                      type="button"
                      onClick={() => onSwitchChannel(v.channel)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer shrink-0 ${
                        active ? 'accent-bg' : 'text-slate-300 hover:bg-white/10'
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

      {/* Slide-out Glass Live Channel Switcher */}
      {showChannelDrawer && target.mediaType === 'live' && onSwitchChannel && (
        <div className="absolute top-0 right-0 bottom-0 z-30 w-80 max-w-[88vw] glass-bar border-l flex flex-col pt-safe pb-safe">
          <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
            <span className="font-display text-sm font-bold text-white">Guia Rápido ({liveChannels.length})</span>
            <button
              type="button"
              onClick={() => setShowChannelDrawer(false)}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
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
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition cursor-pointer ${
                    active ? 'accent-bg text-white shadow' : 'hover:bg-white/5 text-slate-200'
                  }`}
                >
                  <span className="text-xs font-mono tabular-nums opacity-65 w-7">{ch.num}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{ch.name}</p>
                    <p className="text-[10px] opacity-70 truncate">{ch.categoryName}</p>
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
