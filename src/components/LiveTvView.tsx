import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Columns2,
  Heart,
  History,
  Layers,
  Maximize2,
  Play,
  Radio,
  Search,
  Signal,
  Tv,
} from 'lucide-react';
import type { CategoryItem, EpgProgram, GroupedLiveChannel, LiveChannel, PlaylistSource } from '../types/media';
import { VideoSurface } from './VideoSurface';
import { groupLiveChannels, smartMatch } from '../utils/dedupe';

interface LiveTvViewProps {
  playlists: PlaylistSource[];
  activePlaylistId: string;
  onSelectPlaylist: (id: string) => void;
  categories: CategoryItem[];
  channels: LiveChannel[];
  epgByChannel: Record<string, EpgProgram[]>;
  favorites: Set<string>;
  historyIds: Set<string>;
  groupDuplicates: boolean;
  onToggleGroupDuplicates: () => void;
  selectedChannel: LiveChannel | null;
  previousChannel: LiveChannel | null;
  onSelectChannel: (ch: LiveChannel) => void;
  onOpenFullscreen: (ch: LiveChannel, variants?: GroupedLiveChannel['variants']) => void;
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
  groupDuplicates,
  onToggleGroupDuplicates,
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

  // Filter raw channels first by category/favorites/history
  const rawFilteredChannels = useMemo(() => {
    let list = channels;
    if (selectedCat === '__fav__') {
      list = list.filter((c) => favorites.has(c.id));
    } else if (selectedCat === '__hist__') {
      list = list.filter((c) => historyIds.has(c.id));
    } else if (selectedCat !== '__all__') {
      list = list.filter((c) => c.categoryId === selectedCat);
    }
    return list;
  }, [channels, selectedCat, favorites, historyIds]);

  // Smart channel grouping (merges 4K / FHD / HD / SD / H265 / Alt into 1 clean channel row)
  const groupedChannels = useMemo(() => {
    const grouped = groupLiveChannels(rawFilteredChannels, groupDuplicates);
    if (!channelQuery.trim()) return grouped;
    return grouped.filter((g) =>
      smartMatch(
        `${g.cleanName} ${g.categoryName} ${g.variants.map((v) => v.channel.name).join(' ')}`,
        channelQuery
      )
    );
  }, [rawFilteredChannels, groupDuplicates, channelQuery]);

  const savedRowsCount = useMemo(() => {
    if (!groupDuplicates) return 0;
    const allGrouped = groupLiveChannels(rawFilteredChannels, true);
    return Math.max(0, rawFilteredChannels.length - allGrouped.length);
  }, [groupDuplicates, rawFilteredChannels]);

  const activeChannel = selectedChannel || groupedChannels[0]?.variants[0]?.channel || channels[0] || null;

  // Find the group containing the active channel so we can render its 1-click Signal/Quality switcher
  const activeGroup = useMemo(() => {
    if (!activeChannel) return null;
    const inFiltered = groupedChannels.find((g) => g.variants.some((v) => v.channel.id === activeChannel.id));
    if (inFiltered) return inFiltered;
    // Fallback: search across full grouped catalog if user changed category filter
    const allGrouped = groupLiveChannels(channels, groupDuplicates);
    return allGrouped.find((g) => g.variants.some((v) => v.channel.id === activeChannel.id)) || null;
  }, [activeChannel, groupedChannels, channels, groupDuplicates]);

  const activeEpgList = activeChannel
    ? epgByChannel[activeChannel.epgChannelId || ''] ||
      epgByChannel[activeGroup?.epgChannelId || ''] ||
      epgByChannel[activeChannel.id]
    : undefined;
  const currentProgram = getCurrentProgram(activeEpgList, now);

  const progressPct = currentProgram
    ? Math.max(0, Math.min(100, ((now - currentProgram.start) / Math.max(1, currentProgram.end - currentProgram.start)) * 100))
    : 0;
  const remainingMins = currentProgram ? Math.max(0, Math.round((currentProgram.end - now) / 60000)) : null;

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

  const favCount = useMemo(() => channels.filter((c) => favorites.has(c.id)).length, [channels, favorites]);
  const histCount = useMemo(() => channels.filter((c) => historyIds.has(c.id)).length, [channels, historyIds]);

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">
      {/* DESKTOP / TV LEFT COLUMN: Playlists & Categories (>= md) */}
      <aside className="hidden md:flex w-60 lg:w-64 shrink-0 bg-surface-950/75 border-r border-surface-500/15 flex-col min-h-0">
        <div className="p-3 border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => setPlaylistsOpen((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.07] text-xs font-semibold text-white transition cursor-pointer"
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
                      ? 'accent-soft-bg accent-text font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  {pl.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedCat('__all__');
              setVisibleLimit(80);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
              selectedCat === '__all__' ? 'bg-white text-slate-950 font-semibold shadow' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <span>Todos os canais</span>
            <span className="text-[11px] tabular-nums opacity-70">{channels.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedCat('__fav__')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
              selectedCat === '__fav__' ? 'bg-white text-slate-950 font-semibold shadow' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2">
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              Favoritos
            </span>
            <span className="text-[11px] tabular-nums opacity-70">{favCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedCat('__hist__')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
              selectedCat === '__hist__' ? 'bg-white text-slate-950 font-semibold shadow' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2">
              <History className="w-3.5 h-3.5 text-sky-400" />
              Recentes
            </span>
            <span className="text-[11px] tabular-nums opacity-70">{histCount}</span>
          </button>

          <div className="my-2 h-px bg-white/[0.06]" />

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
                    ? 'accent-bg text-white font-semibold shadow-[0_4px_16px_-4px_var(--accent-glow)]'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                }`}
              >
                <span className="truncate text-left">{cat.name}</span>
                <span className="text-[10px] tabular-nums opacity-70 ml-2 shrink-0">{cat.count}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* MAIN LIVE WORKSPACE */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* TOP PLAYER & NOW PLAYING */}
        <div className="shrink-0 md:p-4 border-b border-surface-500/15 bg-surface-950/70 backdrop-blur-md flex flex-col lg:flex-row gap-3 lg:gap-5">
          {/* 16:9 Live Preview Window */}
          <div
            className="w-full lg:w-[390px] xl:w-[460px] aspect-video max-h-[32dvh] md:max-h-none md:rounded-2xl overflow-hidden md:border border-white/10 bg-black shrink-0 relative group cursor-pointer md:shadow-[0_20px_50px_-15px_rgba(0,0,0,0.85)]"
            onClick={() => activeChannel && onOpenFullscreen(activeChannel, activeGroup?.variants)}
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
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[10px] font-bold tracking-wider text-white pointer-events-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                  AO VIVO
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenFullscreen(activeChannel, activeGroup?.variants);
                  }}
                  className="absolute top-2.5 right-2.5 p-2 rounded-xl bg-black/65 hover:bg-black/90 text-white border border-white/15 md:opacity-0 md:group-hover:opacity-100 transition cursor-pointer"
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

          {/* Active Channel, Signal Switcher & Program Details */}
          <div className="px-3.5 pb-3 md:px-0 md:pb-0 flex-1 min-w-0 flex flex-col justify-between">
            {activeChannel ? (
              <>
                <div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300 font-mono tabular-nums">
                      CH {activeGroup?.num || activeChannel.num}
                    </span>
                    <span className="truncate">{activeChannel.categoryName}</span>
                  </div>

                  <h1 className="mt-1 font-display text-base sm:text-lg lg:text-2xl font-bold text-white truncate">
                    {currentProgram ? currentProgram.title : activeGroup?.cleanName || activeChannel.name}
                  </h1>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-300">
                    <span className="font-semibold accent-text">{activeGroup?.cleanName || activeChannel.name}</span>
                    {currentProgram && (
                      <>
                        <span className="text-slate-600">•</span>
                        <span className="tabular-nums text-slate-300">
                          {formatClock(currentProgram.start)} – {formatClock(currentProgram.end)}
                        </span>
                        {remainingMins !== null && (
                          <span className="text-slate-400 tabular-nums">({remainingMins} min)</span>
                        )}
                      </>
                    )}
                  </div>

                  {currentProgram && (
                    <div className="mt-2 w-full max-w-md h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full accent-bg transition-all duration-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  )}

                  {/* 1-CLICK SIGNAL / QUALITY SWITCHER FOR GROUPED CHANNELS */}
                  {activeGroup && activeGroup.variants.length > 1 && (
                    <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                        <Signal className="w-3 h-3 accent-text" />
                        Sinais:
                      </span>
                      {activeGroup.variants.map((v) => {
                        const isActiveSignal = v.channel.id === activeChannel.id;
                        return (
                          <button
                            key={v.channel.id}
                            type="button"
                            onClick={() => onSelectChannel(v.channel)}
                            className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                              isActiveSignal
                                ? 'accent-bg border-transparent shadow'
                                : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/10'
                            }`}
                            title={v.channel.name}
                          >
                            {v.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {(!activeGroup || activeGroup.variants.length <= 1) && (
                    <p className="hidden md:line-clamp-2 mt-2 text-xs text-slate-400 max-w-2xl leading-relaxed">
                      {currentProgram?.description ||
                        'Clique no preview ou pressione Enter no canal selecionado para abrir o player em tela cheia.'}
                    </p>
                  )}
                </div>

                {/* Action Pills */}
                <div className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={() => onOpenFullscreen(activeChannel, activeGroup?.variants)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl accent-bg text-xs font-semibold hover:brightness-110 active:scale-95 transition cursor-pointer shadow-[0_6px_18px_-4px_var(--accent-glow)]"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Tela Cheia
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(activeChannel.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border active:scale-95 transition cursor-pointer ${
                      favorites.has(activeChannel.id)
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        : 'bg-white/[0.05] border-white/10 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${favorites.has(activeChannel.id) ? 'fill-rose-500 text-rose-500' : ''}`} />
                    {favorites.has(activeChannel.id) ? 'Favorito' : 'Favoritar'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onAddToMultiview(activeChannel)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 active:scale-95 transition cursor-pointer"
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    Multi-Tela
                  </button>

                  {previousChannel && previousChannel.id !== activeChannel.id && (
                    <button
                      type="button"
                      onClick={onRecallPrevious}
                      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-300 active:scale-95 transition cursor-pointer"
                      title="Atalho: R"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span className="max-w-28 truncate">{previousChannel.name}</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="text-sm text-slate-400">Nenhum canal encontrado nesta playlist.</div>
            )}
          </div>
        </div>

        {/* MOBILE HORIZONTAL CATEGORY PILLS + SEARCH + GROUP TOGGLE (< md) */}
        <div className="md:hidden shrink-0 px-3 py-2.5 bg-surface-950/85 border-b border-surface-500/15 space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedCat('__all__')}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                selectedCat === '__all__' ? 'bg-white text-slate-950' : 'bg-white/[0.06] text-slate-300'
              }`}
            >
              Todos ({channels.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedCat('__fav__')}
              className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                selectedCat === '__fav__' ? 'bg-white text-slate-950' : 'bg-white/[0.06] text-slate-300'
              }`}
            >
              <Heart className="w-3 h-3 text-rose-400" />
              Favoritos ({favCount})
            </button>
            <button
              type="button"
              onClick={() => setSelectedCat('__hist__')}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                selectedCat === '__hist__' ? 'bg-white text-slate-950' : 'bg-white/[0.06] text-slate-300'
              }`}
            >
              Recentes
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCat(cat.id);
                  setVisibleLimit(80);
                }}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                  selectedCat === cat.id ? 'accent-bg font-semibold' : 'bg-white/[0.06] text-slate-300'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={channelQuery}
                onChange={(e) => setChannelQuery(e.target.value)}
                placeholder="Filtrar canal ao vivo..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-xs text-white placeholder-slate-500"
              />
            </div>

            <button
              type="button"
              onClick={onToggleGroupDuplicates}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                groupDuplicates
                  ? 'accent-soft-bg accent-border text-white'
                  : 'bg-white/[0.04] border-white/10 text-slate-400'
              }`}
              title="Agrupar sinais 4K / FHD / HD / SD do mesmo canal"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{savedRowsCount > 0 && groupDuplicates ? `-${savedRowsCount}` : 'Agrupar'}</span>
            </button>
          </div>
        </div>

        {/* DESKTOP EPG HEADER BAR (>= md) */}
        <div className="hidden md:flex shrink-0 px-4 py-2.5 bg-surface-900/70 border-b border-surface-500/15 items-center gap-3">
          <div className="w-56 lg:w-64 shrink-0 flex items-center gap-2">
            <span className="text-xs font-semibold accent-text capitalize whitespace-nowrap tabular-nums">
              {todayFormatted}
            </span>
          </div>

          <div className="grid grid-cols-4 flex-1 text-[11px] text-slate-400 font-mono tabular-nums">
            {timelineTicks.map((tk) => (
              <span key={tk}>{formatClock(tk)}</span>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleGroupDuplicates}
            className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
              groupDuplicates
                ? 'accent-soft-bg accent-border text-white'
                : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
            }`}
            title="Agrupa sinais 4K, FHD, HD, SD e Alt do mesmo canal em 1 única linha"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Agrupar sinais</span>
            {groupDuplicates && savedRowsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-white/15 text-[10px] tabular-nums">
                -{savedRowsCount}
              </span>
            )}
          </button>

          <div className="relative w-44 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
            <input
              type="text"
              value={channelQuery}
              onChange={(e) => setChannelQuery(e.target.value)}
              placeholder="Filtrar canal..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-xs text-white placeholder-slate-500"
            />
          </div>
        </div>

        {/* GROUPED CHANNEL LIST & EPG TIMELINE */}
        <div className="flex-1 overflow-y-auto relative">
          {groupedChannels.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-500 p-8 text-center">
              <Radio className="w-10 h-10 mb-3 opacity-35" />
              <p className="text-sm font-medium text-slate-300">Nenhum canal encontrado</p>
              <p className="text-xs mt-1">Tente limpar o filtro ou escolher outra categoria.</p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.04] pb-6">
              {groupedChannels.slice(0, visibleLimit).map((group) => {
                const isSelected = Boolean(
                  activeChannel && group.variants.some((v) => v.channel.id === activeChannel.id)
                );
                const primaryCh =
                  (isSelected && activeChannel) || group.variants[0].channel;
                const chPrograms =
                  epgByChannel[group.epgChannelId || ''] ||
                  epgByChannel[primaryCh.epgChannelId || ''] ||
                  epgByChannel[primaryCh.id] ||
                  [];
                const liveProg = getCurrentProgram(chPrograms, now);
                const livePct = liveProg
                  ? Math.max(0, Math.min(100, ((now - liveProg.start) / Math.max(1, liveProg.end - liveProg.start)) * 100))
                  : 0;
                const initials = group.cleanName
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase();

                return (
                  <div
                    key={group.groupKey}
                    tabIndex={0}
                    onClick={() => {
                      if (isSelected) onOpenFullscreen(primaryCh, group.variants);
                      else onSelectChannel(group.variants[0].channel);
                    }}
                    onDoubleClick={() => onOpenFullscreen(primaryCh, group.variants)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (isSelected) onOpenFullscreen(primaryCh, group.variants);
                        else onSelectChannel(group.variants[0].channel);
                      }
                    }}
                    className={`flex items-stretch min-h-[64px] md:min-h-[58px] px-3.5 md:px-4 transition cursor-pointer ${
                      isSelected
                        ? 'bg-white/[0.08] border-l-2 accent-border'
                        : 'hover:bg-white/[0.03] active:bg-white/[0.06]'
                    }`}
                  >
                    {/* MOBILE CHANNEL CARD (< md) */}
                    <div className="flex md:hidden items-center gap-3 w-full py-2.5">
                      <div className="w-12 h-9 rounded-xl bg-surface-900 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                        {group.logo ? (
                          <img
                            src={group.logo}
                            alt={group.cleanName}
                            loading="lazy"
                            className="w-full h-full object-contain p-1"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <span className="text-[11px] font-bold text-slate-300">{initials}</span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">{group.num}</span>
                          <p className={`text-sm font-semibold truncate ${isSelected ? 'accent-text' : 'text-white'}`}>
                            {group.cleanName}
                          </p>
                          {group.variants.length > 1 && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded-md preset-tonal-primary text-[9px] font-bold tabular-nums">
                              {group.variants.length} sinais
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 truncate mt-0.5">
                          {liveProg
                            ? `${liveProg.title} · ${formatClock(liveProg.start)}–${formatClock(liveProg.end)}`
                            : group.variants.length > 1
                              ? group.variants.map((v) => v.label).join(' · ')
                              : group.categoryName}
                        </p>
                        {liveProg && (
                          <div className="mt-1.5 w-full h-1 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full accent-bg rounded-full" style={{ width: `${livePct}%` }} />
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenFullscreen(primaryCh, group.variants);
                        }}
                        aria-label={`Assistir ${group.cleanName}`}
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition active:scale-95 ${
                          isSelected ? 'accent-bg' : 'bg-white/[0.06] text-slate-300'
                        }`}
                      >
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </button>
                    </div>

                    {/* DESKTOP CHANNEL + HORIZONTAL EPG TIMELINE (>= md) */}
                    <div className="hidden md:flex items-stretch w-full">
                      <div className="w-64 lg:w-72 shrink-0 flex items-center gap-3 py-2 pr-3 border-r border-white/[0.06]">
                        <span
                          className={`text-xs font-mono tabular-nums w-7 text-right shrink-0 ${
                            isSelected ? 'accent-text font-bold' : 'text-slate-500'
                          }`}
                        >
                          {group.num}
                        </span>

                        <div className="w-11 h-8 rounded-lg bg-surface-900 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                          {group.logo ? (
                            <img
                              src={group.logo}
                              alt={group.cleanName}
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
                          <div className="flex items-center gap-1.5">
                            <p
                              className={`text-xs font-medium truncate ${
                                isSelected ? 'accent-text font-semibold' : 'text-slate-100'
                              }`}
                            >
                              {group.cleanName}
                            </p>
                            {group.variants.length > 1 && (
                              <span className="shrink-0 px-1.5 py-0.5 rounded preset-tonal-primary text-[9px] font-bold tabular-nums">
                                {group.variants.length}x
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500 truncate">
                            {group.variants.length > 1
                              ? group.variants.map((v) => v.label).join(' · ')
                              : group.categoryName}
                          </p>
                        </div>

                        {isSelected && <Play className="w-3.5 h-3.5 accent-text fill-current shrink-0" />}
                      </div>

                      <div className="flex-1 relative py-1.5 pl-3 flex items-center gap-1.5 overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 w-px accent-bg opacity-70 pointer-events-none z-10"
                          style={{ left: `${nowMarkerPct}%` }}
                        />

                        {chPrograms.length > 0 ? (
                          chPrograms.slice(0, 4).map((prog) => {
                            const isNow = prog.start <= now && prog.end >= now;
                            return (
                              <div
                                key={prog.id}
                                className={`flex-1 min-w-[140px] px-3 py-1.5 rounded-xl border text-left truncate transition ${
                                  isNow
                                    ? isSelected
                                      ? 'bg-white/[0.14] border-white/25 text-white'
                                      : 'bg-white/[0.06] border-white/10 text-slate-100'
                                    : 'bg-white/[0.02] border-white/[0.05] text-slate-400'
                                }`}
                              >
                                <p className="text-xs font-medium truncate">{prog.title}</p>
                                <p className="text-[10px] opacity-70 font-mono tabular-nums">
                                  {formatClock(prog.start)} – {formatClock(prog.end)}
                                </p>
                              </div>
                            );
                          })
                        ) : (
                          <div className="flex-1 px-3 py-1.5 rounded-xl bg-white/[0.02] border border-white/[0.05] text-xs text-slate-500 flex items-center justify-between">
                            <span className="truncate">{liveProg?.title || 'Sem guia EPG carregado para este canal'}</span>
                            <span className="text-[10px] text-slate-600 ml-2 shrink-0">Clique para assistir</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {groupedChannels.length > visibleLimit && (
                <div className="p-4 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 100)}
                    className="px-5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    Carregar mais canais ({groupedChannels.length - visibleLimit} restantes)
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
