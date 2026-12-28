import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Columns2,
  Heart,
  History,
  Maximize2,
  Play,
  Radio,
  Search,
  Tv,
} from 'lucide-react';
import type { CategoryItem, EpgProgram, LiveChannel, PlaylistSource } from '../types/media';
import { VideoSurface } from './VideoSurface';
import { smartMatch } from '../utils/dedupe';

interface LiveTvViewProps {
  playlists: PlaylistSource[];
  activePlaylistId: string;
  onSelectPlaylist: (id: string) => void;
  categories: CategoryItem[];
  channels: LiveChannel[];
  epgByChannel: Record<string, EpgProgram[]>;
  favorites: Set<string>;
  historyIds: Set<string>;
  selectedChannel: LiveChannel | null;
  previousChannel: LiveChannel | null;
  onSelectChannel: (ch: LiveChannel) => void;
  onOpenFullscreen: (ch: LiveChannel) => void;
  onToggleFavorite: (id: string) => void;
  onAddToMultiview: (ch: LiveChannel) => void;
  onRecallPrevious: () => void;
  onRequestShortEpg?: (ch: LiveChannel) => void;
}

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function getCurrentProgram(programs: EpgProgram[] | undefined, now: number): EpgProgram | null {
  if (!programs || programs.length === 0) return null;
  return programs.find((p) => p.start <= now && p.end >= now) || programs[0] || null;
}

export const LiveTvView: React.FC<LiveTvViewProps> = ({
  playlists,
  activePlaylistId,
  onSelectPlaylist,
  categories,
  channels,
  epgByChannel,
  favorites,
  historyIds,
  selectedChannel,
  previousChannel,
  onSelectChannel,
  onOpenFullscreen,
  onToggleFavorite,
  onAddToMultiview,
  onRecallPrevious,
  onRequestShortEpg,
}) => {
  const [selectedCat, setSelectedCat] = useState<string>('__all__');
  const [channelQuery, setChannelQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(80);
  const [playlistsOpen, setPlaylistsOpen] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (selectedChannel && onRequestShortEpg) {
      const key = selectedChannel.epgChannelId || selectedChannel.id;
      if (!epgByChannel[key]) {
        onRequestShortEpg(selectedChannel);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChannel?.id]);

  const filteredChannels = useMemo(() => {
    let list = channels;
    if (selectedCat === '__fav__') {
      list = list.filter((c) => favorites.has(c.id));
    } else if (selectedCat === '__hist__') {
      list = list.filter((c) => historyIds.has(c.id));
    } else if (selectedCat !== '__all__') {
      list = list.filter((c) => c.categoryId === selectedCat);
    }

    if (channelQuery.trim()) {
      list = list.filter((c) => smartMatch(`${c.name} ${c.categoryName}`, channelQuery));
    }
    return list;
  }, [channels, selectedCat, favorites, historyIds, channelQuery]);

  const activeChannel = selectedChannel || filteredChannels[0] || channels[0] || null;
  const activeEpgList = activeChannel
    ? epgByChannel[activeChannel.epgChannelId || ''] || epgByChannel[activeChannel.id]
    : undefined;
  const currentProgram = getCurrentProgram(activeEpgList, now);

  const progressPct = currentProgram
    ? Math.max(0, Math.min(100, ((now - currentProgram.start) / Math.max(1, currentProgram.end - currentProgram.start)) * 100))
    : 0;
  const remainingMins = currentProgram ? Math.max(0, Math.round((currentProgram.end - now) / 60000)) : null;

  // Timeline header ticks (3 slots starting from current half-hour)
  const timelineStart = useMemo(() => {
    const d = new Date(now);
    d.setMinutes(d.getMinutes() < 30 ? 0 : 30, 0, 0);
    return d.getTime() - 30 * 60 * 1000;
  }, [now]);

  const timelineTicks = [
    timelineStart,
    timelineStart + 30 * 60 * 1000,
    timelineStart + 60 * 60 * 1000,
    timelineStart + 90 * 60 * 1000,
  ];
  const timelineSpanMs = 120 * 60 * 1000;
  const nowMarkerPct = Math.max(0, Math.min(100, ((now - timelineStart) / timelineSpanMs) * 100));

  const todayFormatted = new Date(now).toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">
      {/* Column 1: Playlists & Groups (TiviMate-style clean dark column) */}
      <aside className="w-60 lg:w-64 shrink-0 bg-[#0d1320] border-r border-white/5 flex flex-col min-h-0">
        <div className="p-3 border-b border-white/5">
          <button
            type="button"
            onClick={() => setPlaylistsOpen((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-white transition cursor-pointer"
          >
            <span className="truncate">
              {playlists.find((p) => p.id === activePlaylistId)?.name || 'Playlist ativa'}
            </span>
            {playlistsOpen ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
          </button>

          {playlistsOpen && playlists.length > 1 && (
            <div className="mt-1.5 space-y-1">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    onSelectPlaylist(pl.id);
                    setSelectedCat('__all__');
                  }}
                  className={`w-full text-left px-3 py-1.5 rounded-lg text-xs truncate transition cursor-pointer ${
                    pl.id === activePlaylistId
                      ? 'accent-soft-bg accent-text font-medium'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  {pl.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Category list */}
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedCat('__all__');
              setVisibleLimit(80);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
              selectedCat === '__all__' ? 'bg-white text-slate-950 font-semibold' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <span>Todos os canais</span>
            <span className="text-[11px] opacity-70">{channels.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedCat('__fav__')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
              selectedCat === '__fav__' ? 'bg-white text-slate-950 font-semibold' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2">
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              Favoritos
            </span>
            <span className="text-[11px] opacity-70">
              {channels.filter((c) => favorites.has(c.id)).length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedCat('__hist__')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
              selectedCat === '__hist__' ? 'bg-white text-slate-950 font-semibold' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2">
              <History className="w-3.5 h-3.5 text-sky-400" />
              Recentes
            </span>
            <span className="text-[11px] opacity-70">
              {channels.filter((c) => historyIds.has(c.id)).length}
            </span>
          </button>

          <div className="my-2 h-px bg-white/5" />

          {categories.map((cat) => {
            const active = selectedCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCat(cat.id);
                  setVisibleLimit(80);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                  active
                    ? 'accent-bg text-white font-semibold shadow-sm'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                }`}
              >
                <span className="truncate text-left">{cat.name}</span>
                <span className="text-[10px] opacity-70 ml-2 shrink-0">{cat.count}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Workspace: Top Live Preview + Bottom EPG Channel Grid */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0b0f17]">
        {/* Top Preview & Program Details */}
        <div className="shrink-0 p-4 border-b border-white/5 bg-[#0e1422]/60 flex flex-col lg:flex-row gap-4">
          {/* 16:9 Live Preview Window */}
          <div
            className="w-full lg:w-[380px] xl:w-[440px] aspect-video rounded-xl overflow-hidden border border-white/10 bg-black shrink-0 relative group cursor-pointer shadow-xl"
            onClick={() => activeChannel && onOpenFullscreen(activeChannel)}
          >
            {activeChannel ? (
              <>
                <VideoSurface
                  src={activeChannel.streamUrl}
                  fallbackSrc={activeChannel.fallbackUrl}
                  isLive={true}
                  muted={false}
                  autoPlay={true}
                />
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm border border-white/10 text-[10px] font-semibold text-white pointer-events-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                  AO VIVO
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenFullscreen(activeChannel);
                  }}
                  className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-white border border-white/15 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  title="Assistir em Tela Cheia"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 text-xs gap-2">
                <Tv className="w-8 h-8 opacity-40" />
                <span>Selecione um canal abaixo</span>
              </div>
            )}
          </div>

          {/* Active Channel & Program Metadata */}
          <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
            {activeChannel ? (
              <>
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                    <span className="px-2 py-0.5 rounded bg-white/5 text-slate-300 font-mono">
                      CH {activeChannel.num}
                    </span>
                    <span className="truncate">{activeChannel.categoryName}</span>
                    {activeChannel.quality && (
                      <span className="px-1.5 py-0.5 rounded border border-white/15 text-[10px] font-semibold text-slate-200">
                        {activeChannel.quality}
                      </span>
                    )}
                  </div>

                  <h1 className="text-xl lg:text-2xl font-bold text-white truncate">
                    {currentProgram ? currentProgram.title : activeChannel.name}
                  </h1>

                  <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-300">
                    <span className="font-medium accent-text">{activeChannel.name}</span>
                    {currentProgram && (
                      <>
                        <span className="text-slate-500">•</span>
                        <span>
                          {formatClock(currentProgram.start)} – {formatClock(currentProgram.end)}
                        </span>
                        {remainingMins !== null && (
                          <span className="text-slate-400">({remainingMins} min restantes)</span>
                        )}
                      </>
                    )}
                  </div>

                  {currentProgram && (
                    <div className="mt-2.5 w-full max-w-md h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full accent-bg transition-all duration-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  )}

                  <p className="mt-2.5 text-xs text-slate-400 line-clamp-2 max-w-2xl leading-relaxed">
                    {currentProgram?.description ||
                      'Clique no preview ou pressione Enter no canal selecionado para abrir o player em tela cheia com zapping rápido.'}
                  </p>
                </div>

                {/* Quick Action Bar */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenFullscreen(activeChannel)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl accent-bg text-white text-xs font-semibold hover:brightness-110 transition cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Tela Cheia
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(activeChannel.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                      favorites.has(activeChannel.id)
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        : 'bg-white/[0.04] border-white/10 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${favorites.has(activeChannel.id) ? 'fill-rose-500 text-rose-500' : ''}`} />
                    {favorites.has(activeChannel.id) ? 'Favoritado' : 'Favoritar'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onAddToMultiview(activeChannel)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 transition cursor-pointer"
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    Multi-Tela
                  </button>

                  {previousChannel && previousChannel.id !== activeChannel.id && (
                    <button
                      type="button"
                      onClick={onRecallPrevious}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-300 transition cursor-pointer"
                      title="Atalho: R"
                    >
                      <History className="w-3.5 h-3.5" />
                      Voltar: {previousChannel.name}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="text-sm text-slate-400">Nenhum canal encontrado nesta playlist.</div>
            )}
          </div>
        </div>

        {/* EPG Header Bar + Quick Filter */}
        <div className="shrink-0 px-4 py-2.5 bg-[#0e1422] border-b border-white/5 flex items-center gap-4">
          <div className="w-56 lg:w-64 shrink-0 flex items-center gap-2">
            <span className="text-xs font-medium accent-text capitalize whitespace-nowrap">{todayFormatted}</span>
          </div>

          <div className="hidden md:grid grid-cols-4 flex-1 text-[11px] text-slate-400 font-mono">
            {timelineTicks.map((tk) => (
              <span key={tk}>{formatClock(tk)}</span>
            ))}
          </div>

          <div className="relative w-44 sm:w-52 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
            <input
              type="text"
              value={channelQuery}
              onChange={(e) => setChannelQuery(e.target.value)}
              placeholder="Filtrar canal..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#0b0f17] border border-white/10 text-xs text-white placeholder-slate-500"
            />
          </div>
        </div>

        {/* Channel + EPG Timeline Rows */}
        <div className="flex-1 overflow-y-auto relative">
          {filteredChannels.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-500 p-8 text-center">
              <Radio className="w-10 h-10 mb-3 opacity-35" />
              <p className="text-sm font-medium text-slate-300">Nenhum canal encontrado</p>
              <p className="text-xs mt-1">Tente limpar o filtro ou escolher outra categoria à esquerda.</p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {filteredChannels.slice(0, visibleLimit).map((ch) => {
                const isSelected = activeChannel?.id === ch.id;
                const chPrograms = epgByChannel[ch.epgChannelId || ''] || epgByChannel[ch.id] || [];
                const liveProg = getCurrentProgram(chPrograms, now);
                const initials = ch.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase();

                return (
                  <div
                    key={ch.id}
                    tabIndex={0}
                    onClick={() => {
                      if (isSelected) onOpenFullscreen(ch);
                      else onSelectChannel(ch);
                    }}
                    onDoubleClick={() => onOpenFullscreen(ch)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (isSelected) onOpenFullscreen(ch);
                        else onSelectChannel(ch);
                      }
                    }}
                    className={`flex items-stretch min-h-[58px] px-4 transition cursor-pointer ${
                      isSelected ? 'bg-white/[0.07]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    {/* Channel Identity */}
                    <div className="w-60 lg:w-72 shrink-0 flex items-center gap-3 py-2 pr-3 border-r border-white/5">
                      <span
                        className={`text-xs font-mono w-7 text-right shrink-0 ${
                          isSelected ? 'accent-text font-bold' : 'text-slate-500'
                        }`}
                      >
                        {ch.num}
                      </span>

                      <div className="w-11 h-8 rounded-lg bg-[#161e2e] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                        {ch.logo ? (
                          <img
                            src={ch.logo}
                            alt={ch.name}
                            loading="lazy"
                            className="w-full h-full object-contain p-0.5"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <span className="text-[10px] font-bold text-slate-300 tracking-tight">{initials}</span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-medium truncate ${
                            isSelected ? 'accent-text font-semibold' : 'text-slate-100'
                          }`}
                        >
                          {ch.name}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">{ch.categoryName}</p>
                      </div>

                      {isSelected && <Play className="w-3.5 h-3.5 accent-text fill-current shrink-0" />}
                    </div>

                    {/* EPG Horizontal Program Track */}
                    <div className="flex-1 relative py-1.5 pl-3 flex items-center gap-1.5 overflow-hidden">
                      {/* Current time indicator line */}
                      <div
                        className="hidden md:block absolute top-0 bottom-0 w-px accent-bg opacity-65 pointer-events-none z-10"
                        style={{ left: `${nowMarkerPct}%` }}
                      />

                      {chPrograms.length > 0 ? (
                        chPrograms.slice(0, 4).map((prog) => {
                          const isNow = prog.start <= now && prog.end >= now;
                          return (
                            <div
                              key={prog.id}
                              className={`flex-1 min-w-[140px] px-3 py-1.5 rounded-lg border text-left truncate ${
                                isNow
                                  ? isSelected
                                    ? 'bg-white/15 border-white/25 text-white'
                                    : 'bg-white/[0.06] border-white/10 text-slate-100'
                                  : 'bg-white/[0.02] border-white/5 text-slate-400'
                              }`}
                            >
                              <p className="text-xs font-medium truncate">{prog.title}</p>
                              <p className="text-[10px] opacity-70 font-mono">
                                {formatClock(prog.start)} – {formatClock(prog.end)}
                              </p>
                            </div>
                          );
                        })
                      ) : (
                        <div className="flex-1 px-3 py-1.5 rounded-lg bg-white/[0.02] border border-white/5 text-xs text-slate-500 flex items-center justify-between">
                          <span className="truncate">{liveProg?.title || 'Sem guia EPG carregado para este canal'}</span>
                          <span className="text-[10px] text-slate-600 ml-2 shrink-0">Clique para assistir</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {filteredChannels.length > visibleLimit && (
                <div className="p-4 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 100)}
                    className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    Carregar mais canais ({filteredChannels.length - visibleLimit} restantes)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
