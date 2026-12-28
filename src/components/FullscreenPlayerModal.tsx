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
import type { LiveChannel, PlaybackTarget } from '../types/media';
import { VideoSurface } from './VideoSurface';

interface FullscreenPlayerModalProps {
  target: PlaybackTarget;
  liveChannels?: LiveChannel[];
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
    }, 4000);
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
      // PiP not supported on this browser
    }
  };

  const currentIdx = target.mediaType === 'live' ? liveChannels.findIndex((c) => c.id === target.id) : -1;

  return (
    <div
      ref={containerRef}
      onMouseMove={revealChrome}
      className="fixed inset-0 z-50 bg-black flex flex-col"
    >
      {/* Top Overlay Bar */}
      <div
        className={`absolute top-0 inset-x-0 z-20 flex items-center justify-between px-5 py-4 bg-gradient-to-b from-black/85 via-black/45 to-transparent transition-opacity duration-300 ${
          showChrome || showChannelDrawer ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            title="Voltar (Esc)"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {target.mediaType === 'live' && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-rose-600 text-white">
                  AO VIVO
                </span>
              )}
              <h2 className="text-base font-semibold text-white truncate">{target.title}</h2>
            </div>
            {target.subtitle && <p className="text-xs text-slate-300 truncate">{target.subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {target.mediaType === 'live' && previousChannel && onRecallPrevious && (
            <button
              type="button"
              onClick={onRecallPrevious}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs text-white transition cursor-pointer"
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
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                showChannelDrawer ? 'accent-bg text-white' : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <ListVideo className="w-4 h-4" />
              <span>Canais</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleFavorite}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            title="Favoritar"
          >
            <Heart className={`w-5 h-5 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>

          <button
            type="button"
            onClick={togglePiP}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            title="Picture-in-Picture"
          >
            <PictureInPicture2 className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={toggleBrowserFullscreen}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            title="Tela Cheia (F)"
          >
            <Maximize className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-rose-500/80 text-white transition cursor-pointer"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Video Surface */}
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

        {/* Quick Prev/Next Channel Buttons for Live TV */}
        {target.mediaType === 'live' && liveChannels.length > 1 && onSwitchChannel && showChrome && (
          <div className="absolute bottom-20 left-5 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onSwitchChannel(liveChannels[(currentIdx - 1 + liveChannels.length) % liveChannels.length])
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black/90 text-xs text-white border border-white/15 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" /> Canal Anterior
            </button>
            <button
              type="button"
              onClick={() => onSwitchChannel(liveChannels[(currentIdx + 1) % liveChannels.length])}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black/90 text-xs text-white border border-white/15 cursor-pointer"
            >
              Próximo Canal <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Slide-out Live Channel Switcher Drawer */}
      {showChannelDrawer && target.mediaType === 'live' && onSwitchChannel && (
        <div className="absolute top-0 right-0 bottom-0 z-30 w-80 max-w-[85vw] bg-[#0e1422]/95 backdrop-blur-md border-l border-white/10 flex flex-col">
          <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
            <span className="text-sm font-semibold text-white">Guia Rápido ({liveChannels.length})</span>
            <button
              type="button"
              onClick={() => setShowChannelDrawer(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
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
                    active ? 'accent-bg text-white' : 'hover:bg-white/5 text-slate-200'
                  }`}
                >
                  <span className="text-xs font-mono opacity-65 w-7">{ch.num}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{ch.name}</p>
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
