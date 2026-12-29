import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowsOutSimple,
  Broadcast,
  CaretDown,
  CaretUp,
  ClockCounterClockwise,
  Columns,
  Heart,
  ListBullets,
  LockSimple,
  MagnifyingGlass,
  Play,
  SlidersHorizontal,
  SquaresFour,
  Stack,
  Television,
  WifiHigh,
} from '@phosphor-icons/react';
import type {
  CategoryItem,
  EpgProgram,
  GroupedLiveChannel,
  LiveChannel,
  LivePreferences,
  ParentalConfig,
  PlaylistSource,
} from '../types/media';
import { VideoSurface } from './VideoSurface';
import { groupLiveChannels, smartMatch } from '../utils/dedupe';
import { isCategoryRestricted, isItemRestricted } from '../utils/parental';
import { getLongPressCardProps } from '../utils/tvContextMenu';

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
  prefs: LivePreferences;
  onUpdatePrefs: (patch: Partial<LivePreferences>) => void;
  parentalConfig: ParentalConfig;
  parentalUnlocked: boolean;
  onRequestParentalUnlock: (reason: string, onUnlocked: () => void) => void;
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

function pickPreferredVariant(group: GroupedLiveChannel, preferred: LivePreferences['preferredQuality']): LiveChannel {
  if (preferred === 'auto' || group.variants.length <= 1) return group.variants[0].channel;
  const target = preferred.toUpperCase();
  const exact = group.variants.find((v) => v.tags.some((t) => t.toUpperCase() === target));
  return exact ? exact.channel : group.variants[0].channel;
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
  prefs,
  onUpdatePrefs,
  parentalConfig,
  parentalUnlocked,
  onRequestParentalUnlock,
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
  const [prefsOpen, setPrefsOpen] = useState(false);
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

  const handleSelectCategory = (catId: string, catName: string) => {
    const restricted =
      parentalConfig.enabled &&
      !parentalUnlocked &&
      isCategoryRestricted(catId, catName, parentalConfig);
    if (restricted) {
      onRequestParentalUnlock(`Desbloquear categoria "${catName}"`, () => {
        setSelectedCat(catId);
        setVisibleLimit(80);
      });
      return;
    }
    setSelectedCat(catId);
    setVisibleLimit(80);
  };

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

  const activeChannel = useMemo(() => {
    const candidate = selectedChannel || groupedChannels[0]?.variants[0]?.channel || channels[0] || null;
    if (!candidate) return null;
    if (
      parentalConfig.enabled &&
      !parentalUnlocked &&
      isItemRestricted(candidate.name, candidate.categoryId, candidate.categoryName, parentalConfig)
    ) {
      return null;
    }
    return candidate;
  }, [selectedChannel, groupedChannels, channels, parentalConfig, parentalUnlocked]);

  const activeGroup = useMemo(() => {
    if (!activeChannel) return null;
    const inFiltered = groupedChannels.find((g) => g.variants.some((v) => v.channel.id === activeChannel.id));
    if (inFiltered) return inFiltered;
    const allGrouped = groupLiveChannels(channels, groupDuplicates);
    return allGrouped.find((g) => g.variants.some((v) => v.channel.id === activeChannel.id)) || null;
  }, [activeChannel, groupedChannels, channels, groupDuplicates]);

  const lookupChannelEpg = (epgId?: string, altEpgId?: string, channelId?: string): EpgProgram[] => {
    const keys = [
      epgId,
      epgId?.toLowerCase().trim(),
      altEpgId,
      altEpgId?.toLowerCase().trim(),
      channelId,
    ];
    for (const k of keys) {
      if (k && epgByChannel[k] && epgByChannel[k].length > 0) {
        return epgByChannel[k];
      }
    }
    return [];
  };

  const activeEpgList = activeChannel
    ? lookupChannelEpg(activeChannel.epgChannelId, activeGroup?.epgChannelId, activeChannel.id)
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

  const handleGroupClick = (group: GroupedLiveChannel, openDirect: boolean) => {
    const locked =
      parentalConfig.enabled &&
      !parentalUnlocked &&
      isItemRestricted(group.cleanName, group.categoryId, group.categoryName, parentalConfig);
    const chosen = pickPreferredVariant(group, prefs.preferredQuality);
    const isAlreadySelected = Boolean(
      activeChannel && group.variants.some((v) => v.channel.id === activeChannel.id)
    );
    const playTarget = (isAlreadySelected && activeChannel) || chosen;

    const execute = () => {
      if (openDirect || isAlreadySelected) onOpenFullscreen(playTarget, group.variants);
      else onSelectChannel(chosen);
    };

    if (locked) {
      onRequestParentalUnlock(`Desbloquear canal "${group.cleanName}"`, execute);
      return;
    }
    execute();
  };

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-canvas">
      {/* DESKTOP / TV LEFT CATEGORIES (>= md) */}
      <aside
        data-tv-zone="categories"
        className="hidden md:flex w-56 lg:w-60 shrink-0 bg-surface border-r border-white/[0.07] flex-col min-h-0"
      >
        <div className="p-3 border-b border-white/10">
          <button
            type="button"
            onClick={() => setPlaylistsOpen((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-[8px] bg-elevated border border-white/10 text-xs font-semibold text-ink transition cursor-pointer"
          >
            <span className="truncate">
              {playlists.find((p) => p.id === activePlaylistId)?.name || 'Playlist ativa'}
            </span>
            {playlistsOpen ? <CaretUp size={14} weight="bold" /> : <CaretDown size={14} weight="bold" />}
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
                  className={`w-full text-left px-3 py-1.5 rounded-[6px] text-xs truncate transition cursor-pointer ${
                    pl.id === activePlaylistId
                      ? 'bg-elevated text-accent font-semibold'
                      : 'text-muted hover:text-ink hover:bg-white/5'
                  }`}
                >
                  {pl.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
          <button
            type="button"
            data-tv-active={selectedCat === '__all__' ? 'true' : undefined}
            onClick={() => {
              setSelectedCat('__all__');
              setVisibleLimit(80);
            }}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[10px] text-[13px] transition cursor-pointer ${
              selectedCat === '__all__'
                ? 'bg-accent text-accent-fg font-bold shadow-[0_6px_18px_rgb(var(--accent-rgb)/0.26)]'
                : 'text-muted hover:text-ink hover:bg-white/[0.06] font-medium'
            }`}
          >
            <span>Todos os canais</span>
            <span className={`text-[11px] tabular-nums ${selectedCat === '__all__' ? 'text-accent-fg/85' : 'opacity-65'}`}>
              {channels.length}
            </span>
          </button>

          <button
            type="button"
            data-tv-active={selectedCat === '__fav__' ? 'true' : undefined}
            onClick={() => setSelectedCat('__fav__')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[10px] text-[13px] transition cursor-pointer ${
              selectedCat === '__fav__'
                ? 'bg-accent text-accent-fg font-bold shadow-[0_6px_18px_rgb(var(--accent-rgb)/0.26)]'
                : 'text-muted hover:text-ink hover:bg-white/[0.06] font-medium'
            }`}
          >
            <span className="flex items-center gap-2">
              <Heart size={14} weight="fill" className={selectedCat === '__fav__' ? 'text-accent-fg' : 'text-live'} />
              Favoritos
            </span>
            <span className={`text-[11px] tabular-nums ${selectedCat === '__fav__' ? 'text-accent-fg/85' : 'opacity-65'}`}>
              {favCount}
            </span>
          </button>

          <button
            type="button"
            data-tv-active={selectedCat === '__hist__' ? 'true' : undefined}
            onClick={() => setSelectedCat('__hist__')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[10px] text-[13px] transition cursor-pointer ${
              selectedCat === '__hist__'
                ? 'bg-accent text-accent-fg font-bold shadow-[0_6px_18px_rgb(var(--accent-rgb)/0.26)]'
                : 'text-muted hover:text-ink hover:bg-white/[0.06] font-medium'
            }`}
          >
            <span className="flex items-center gap-2">
              <ClockCounterClockwise
                size={14}
                weight="regular"
                className={selectedCat === '__hist__' ? 'text-accent-fg' : 'text-accent-alt'}
              />
              Recentes
            </span>
            <span className={`text-[11px] tabular-nums ${selectedCat === '__hist__' ? 'text-accent-fg/85' : 'opacity-65'}`}>
              {histCount}
            </span>
          </button>

          <div className="my-2 h-px bg-white/10" />

          {categories.map((cat) => {
            const active = selectedCat === cat.id;
            const locked =
              parentalConfig.enabled &&
              !parentalUnlocked &&
              isCategoryRestricted(cat.id, cat.name, parentalConfig);
            return (
              <button
                key={cat.id}
                type="button"
                data-tv-active={active ? 'true' : undefined}
                onClick={() => handleSelectCategory(cat.id, cat.name)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[10px] text-[13px] transition cursor-pointer ${
                  active
                    ? 'bg-accent text-accent-fg font-bold shadow-[0_6px_18px_rgb(var(--accent-rgb)/0.26)]'
                    : 'text-muted hover:text-ink hover:bg-white/[0.06] font-medium'
                }`}
              >
                <span className="truncate text-left flex items-center gap-1.5 min-w-0">
                  {locked && <LockSimple size={13} weight="fill" className={active ? 'text-accent-fg shrink-0' : 'text-live shrink-0'} />}
                  <span className="truncate">{cat.name}</span>
                </span>
                <span className={`text-[11px] tabular-nums ml-2 shrink-0 ${active ? 'text-accent-fg/85' : 'opacity-65'}`}>
                  {cat.count}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* MAIN LIVE WORKSPACE */}
      <div data-tv-zone="content" className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* TOP PLAYER & NOW PLAYING (compact on mobile so channels fit cleanly below) */}
        <div className="shrink-0 md:p-4 border-b border-white/10 bg-surface flex flex-col lg:flex-row gap-2.5 lg:gap-5">
          <div
            className="w-full lg:w-[390px] xl:w-[440px] aspect-video max-h-[22vh] md:max-h-none md:rounded-[10px] overflow-hidden md:border border-white/10 bg-black shrink-0 relative group cursor-pointer"
            onClick={() => activeChannel && onOpenFullscreen(activeChannel, activeGroup?.variants)}
          >
            {activeChannel ? (
              <>
                <VideoSurface
                  src={activeChannel.streamUrl}
                  fallbackSrc={activeChannel.fallbackUrl}
                  isLive={true}
                  muted={false}
                  autoPlay={prefs.autoPlayLastChannel}
                />
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-canvas/85 border border-white/10 text-[10px] font-bold tracking-wider text-ink pointer-events-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-live" />
                  AO VIVO
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenFullscreen(activeChannel, activeGroup?.variants);
                  }}
                  className="absolute top-2.5 right-2.5 p-2 rounded-[8px] bg-canvas/80 hover:bg-canvas text-ink border border-white/10 md:opacity-0 md:group-hover:opacity-100 transition cursor-pointer"
                  title="Tela cheia"
                >
                  <ArrowsOutSimple size={16} weight="bold" />
                </button>
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-muted text-xs gap-2">
                <Television size={28} weight="regular" className="opacity-50" />
                <span>Selecione um canal abaixo</span>
              </div>
            )}
          </div>

          <div className="px-3.5 pb-3 md:px-0 md:pb-0 flex-1 min-w-0 flex flex-col justify-between">
            {activeChannel ? (
              <>
                <div>
                  <div className="flex items-center gap-2 text-[12px] text-muted tabular-nums">
                    {prefs.showChannelNumbers && (
                      <span className="px-2 py-0.5 rounded-[5px] bg-elevated text-ink font-mono">
                        CH {activeGroup?.num || activeChannel.num}
                      </span>
                    )}
                    <span className="truncate">{activeChannel.categoryName}</span>
                  </div>

                  <h1 className="mt-1.5 font-display text-base sm:text-lg lg:text-2xl font-bold text-ink truncate">
                    {currentProgram ? currentProgram.title : activeGroup?.cleanName || activeChannel.name}
                  </h1>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-muted tabular-nums">
                    <span className="font-semibold text-accent">{activeGroup?.cleanName || activeChannel.name}</span>
                    {currentProgram && (
                      <>
                        <span>•</span>
                        <span>
                          {formatClock(currentProgram.start)} – {formatClock(currentProgram.end)}
                        </span>
                        {remainingMins !== null && <span>({remainingMins} min)</span>}
                      </>
                    )}
                  </div>

                  {currentProgram && prefs.showEpgProgress && (
                    <div className="mt-2 w-full max-w-md h-[3px] rounded-full bg-white/15 overflow-hidden">
                      <div className="h-full bg-accent" style={{ width: `${progressPct}%` }} />
                    </div>
                  )}

                  {activeGroup && activeGroup.variants.length > 1 && (
                    <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted shrink-0 mr-1">
                        <WifiHigh size={13} weight="bold" className="text-accent" />
                        Sinais:
                      </span>
                      {activeGroup.variants.map((v) => {
                        const isActiveSignal = v.channel.id === activeChannel.id;
                        return (
                          <button
                            key={v.channel.id}
                            type="button"
                            onClick={() => onSelectChannel(v.channel)}
                            className={`shrink-0 px-2.5 py-1 rounded-[6px] text-[11px] font-semibold border transition cursor-pointer ${
                              isActiveSignal
                                ? 'bg-accent text-accent-fg border-transparent font-bold'
                                : 'bg-elevated border-white/10 text-ink'
                            }`}
                            title={v.channel.name}
                          >
                            {v.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={() => onOpenFullscreen(activeChannel, activeGroup?.variants)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-accent text-accent-fg text-xs font-bold cursor-pointer"
                  >
                    <Play size={14} weight="fill" />
                    Tela Cheia
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(activeChannel.id)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] text-xs font-medium bg-elevated border border-white/10 text-ink cursor-pointer"
                  >
                    <Heart
                      size={14}
                      weight={favorites.has(activeChannel.id) ? 'fill' : 'regular'}
                      className={favorites.has(activeChannel.id) ? 'text-live' : ''}
                    />
                    {favorites.has(activeChannel.id) ? 'Favorito' : 'Favoritar'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onAddToMultiview(activeChannel)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-elevated border border-white/10 text-xs font-medium text-ink cursor-pointer"
                  >
                    <Columns size={14} weight="regular" />
                    Multi-Tela
                  </button>

                  {previousChannel && previousChannel.id !== activeChannel.id && (
                    <button
                      type="button"
                      onClick={onRecallPrevious}
                      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-elevated border border-white/10 text-xs font-medium text-muted hover:text-ink cursor-pointer"
                      title="Atalho: R"
                    >
                      <ClockCounterClockwise size={14} weight="regular" />
                      <span className="max-w-28 truncate">{previousChannel.name}</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="text-sm text-muted">Selecione um canal livre ou desbloqueie via PIN.</div>
            )}
          </div>
        </div>

        {/* MOBILE CATEGORIES (< md) — Clean single row without giant counts */}
        <div className="md:hidden shrink-0 px-3 py-2 bg-surface border-b border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCat('__all__')}
            className={`shrink-0 px-3 py-1 rounded-[7px] text-xs font-semibold cursor-pointer ${
              selectedCat === '__all__' ? 'bg-accent text-accent-fg' : 'bg-elevated text-muted'
            }`}
          >
            Todos
          </button>
          <button
            type="button"
            onClick={() => setSelectedCat('__fav__')}
            className={`shrink-0 px-3 py-1 rounded-[7px] text-xs font-semibold cursor-pointer ${
              selectedCat === '__fav__' ? 'bg-accent text-accent-fg' : 'bg-elevated text-muted'
            }`}
          >
            Favoritos
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id, cat.name)}
              className={`shrink-0 px-3 py-1 rounded-[7px] text-xs font-medium cursor-pointer ${
                selectedCat === cat.id ? 'bg-accent text-accent-fg font-semibold' : 'bg-elevated text-muted'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* DESKTOP / TV TOOLBAR (>= md only — clean single row, separated from EPG time ruler!) */}
        <div className="hidden md:flex shrink-0 px-4 py-2 bg-canvas border-b border-white/[0.08] items-center justify-between gap-3">
          <div className="relative w-64 lg:w-72">
            <MagnifyingGlass size={15} weight="regular" className="text-muted absolute left-2.5 top-2" />
            <input
              type="text"
              value={channelQuery}
              onChange={(e) => setChannelQuery(e.target.value)}
              placeholder="Filtrar canal..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-[8px] bg-surface border border-white/10 text-xs text-ink placeholder-muted"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleGroupDuplicates}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-xs font-medium border cursor-pointer ${
                groupDuplicates
                  ? 'bg-elevated border-accent text-ink'
                  : 'bg-surface border-white/10 text-muted'
              }`}
            >
              <Stack size={14} weight="regular" />
              <span className="hidden sm:inline">Agrupar sinais</span>
              {groupDuplicates && savedRowsCount > 0 && (
                <span className="text-[11px] text-accent tabular-nums">-{savedRowsCount}</span>
              )}
            </button>

            <div className="flex items-center rounded-[8px] bg-surface border border-white/10 p-0.5">
              <button
                type="button"
                onClick={() => onUpdatePrefs({ viewMode: 'epg' })}
                title="Guia EPG"
                className={`px-2 py-1 rounded-[6px] text-[11px] font-semibold cursor-pointer ${
                  prefs.viewMode === 'epg' ? 'bg-elevated text-accent' : 'text-muted'
                }`}
              >
                EPG
              </button>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ viewMode: 'compact' })}
                title="Lista compacta"
                className={`p-1.5 rounded-[6px] cursor-pointer ${
                  prefs.viewMode === 'compact' ? 'bg-elevated text-accent' : 'text-muted'
                }`}
              >
                <ListBullets size={14} weight="regular" />
              </button>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ viewMode: 'grid' })}
                title="Grade de canais"
                className={`p-1.5 rounded-[6px] cursor-pointer ${
                  prefs.viewMode === 'grid' ? 'bg-elevated text-accent' : 'text-muted'
                }`}
              >
                <SquaresFour size={14} weight="regular" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPrefsOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] border text-xs font-medium cursor-pointer ${
                prefsOpen
                  ? 'bg-accent text-accent-fg border-transparent font-bold'
                  : 'bg-surface border-white/10 text-muted hover:text-ink'
              }`}
            >
              <SlidersHorizontal size={14} weight="regular" />
              <span className="hidden sm:inline">Opções</span>
            </button>
          </div>
        </div>

        {/* DEDICATED FULL-WIDTH EPG TIME RULER (aligned 1:1 with the channel column & EPG timeline bars — ZERO overlapping numbers!) */}
        {prefs.viewMode === 'epg' && (
          <div className="hidden md:flex shrink-0 px-4 py-2 bg-surface/60 border-b border-white/[0.08] items-center">
            <div className="md:w-72 shrink-0 pr-3 border-r border-white/10 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-accent capitalize whitespace-nowrap font-mono-meta">
                {todayFormatted}
              </span>
            </div>
            <div className="flex-1 pl-3 grid grid-cols-4 gap-2 text-[11.5px] text-muted font-mono-meta">
              {timelineTicks.map((tk) => (
                <span key={tk} className="whitespace-nowrap">
                  {formatClock(tk)}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* INLINE LIVE TV PREFERENCES */}
        {prefsOpen && (
          <div className="shrink-0 px-4 py-3 bg-surface border-b border-white/10 flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-muted">Qualidade preferida:</span>
              {(['auto', '4k', 'fhd', 'hd', 'sd'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdatePrefs({ preferredQuality: q })}
                  className={`px-2 py-1 rounded-[6px] border uppercase cursor-pointer ${
                    prefs.preferredQuality === q
                      ? 'bg-accent text-accent-fg border-transparent font-bold'
                      : 'bg-elevated border-white/10 text-ink'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.showChannelNumbers}
                onChange={(e) => onUpdatePrefs({ showChannelNumbers: e.target.checked })}
                className="w-3.5 h-3.5 accent-accent"
              />
              <span>Número do canal</span>
            </label>

            <label className="inline-flex items-center gap-2 text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.showEpgProgress}
                onChange={(e) => onUpdatePrefs({ showEpgProgress: e.target.checked })}
                className="w-3.5 h-3.5 accent-accent"
              />
              <span>Progresso EPG</span>
            </label>

            <label className="inline-flex items-center gap-2 text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.autoPlayLastChannel}
                onChange={(e) => onUpdatePrefs({ autoPlayLastChannel: e.target.checked })}
                className="w-3.5 h-3.5 accent-accent"
              />
              <span>Auto-play preview</span>
            </label>
          </div>
        )}

        {/* CHANNEL LIST / GRID */}
        <div className="flex-1 overflow-y-auto relative">
          {groupedChannels.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-muted p-8 text-center">
              <Broadcast size={34} weight="regular" className="mb-3 opacity-40" />
              <p className="text-sm font-medium text-ink">Nenhum canal encontrado</p>
            </div>
          ) : prefs.viewMode === 'grid' ? (
            /* TILE GRID VIEW */
            <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
              {groupedChannels.slice(0, visibleLimit).map((group) => {
                const isSelected = Boolean(
                  activeChannel && group.variants.some((v) => v.channel.id === activeChannel.id)
                );
                const locked =
                  parentalConfig.enabled &&
                  !parentalUnlocked &&
                  isItemRestricted(group.cleanName, group.categoryId, group.categoryName, parentalConfig);
                return (
                  <button
                    key={group.groupKey}
                    type="button"
                    data-focusable="true"
                    {...(!locked
                      ? getLongPressCardProps({
                          kind: 'live',
                          id: group.variants[0].channel.id,
                          title: group.cleanName,
                          subtitle: group.categoryName,
                          poster: group.logo,
                          liveChannel: group.variants[0].channel,
                        })
                      : {})}
                    onClick={() => handleGroupClick(group, false)}
                    className={`rounded-[10px] p-4 border text-left flex flex-col justify-between gap-3 cursor-pointer ${
                      isSelected ? 'bg-elevated border-accent' : 'bg-surface border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-11 h-11 rounded-[8px] bg-canvas border border-white/10 flex items-center justify-center overflow-hidden">
                        {group.logo && !locked ? (
                          <img src={group.logo} alt={group.cleanName} className="w-full h-full object-contain p-1.5" />
                        ) : locked ? (
                          <LockSimple size={18} weight="fill" className="text-live" />
                        ) : (
                          <Television size={18} weight="regular" className="text-muted" />
                        )}
                      </div>
                      {prefs.showChannelNumbers && (
                        <span className="text-[11px] font-mono tabular-nums text-muted">{group.num}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-ink truncate">{group.cleanName}</p>
                      <p className="text-[12px] text-muted truncate mt-0.5">
                        {locked
                          ? 'Protegido por PIN'
                          : group.variants.length > 1
                            ? `${group.variants.length} sinais`
                            : group.categoryName}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            /* EPG OR COMPACT LIST VIEW */
            <div className="divide-y divide-white/[0.06] pb-6">
              {groupedChannels.slice(0, visibleLimit).map((group) => {
                const isSelected = Boolean(
                  activeChannel && group.variants.some((v) => v.channel.id === activeChannel.id)
                );
                const locked =
                  parentalConfig.enabled &&
                  !parentalUnlocked &&
                  isItemRestricted(group.cleanName, group.categoryId, group.categoryName, parentalConfig);
                const primaryCh = (isSelected && activeChannel) || group.variants[0].channel;
                const chPrograms = lookupChannelEpg(group.epgChannelId, primaryCh.epgChannelId, primaryCh.id);
                const liveProg = getCurrentProgram(chPrograms, now);
                const livePct = liveProg
                  ? Math.max(0, Math.min(100, ((now - liveProg.start) / Math.max(1, liveProg.end - liveProg.start)) * 100))
                  : 0;

                return (
                  <div
                    key={group.groupKey}
                    role="button"
                    tabIndex={0}
                    data-focusable="true"
                    {...(!locked
                      ? getLongPressCardProps({
                          kind: 'live',
                          id: primaryCh.id,
                          title: group.cleanName,
                          subtitle: group.categoryName,
                          poster: group.logo,
                          epgNowTitle: liveProg?.title,
                          liveChannel: primaryCh,
                        })
                      : {})}
                    onClick={() => handleGroupClick(group, false)}
                    onDoubleClick={() => handleGroupClick(group, true)}
                    className={`flex items-stretch ${
                      prefs.viewMode === 'compact' ? 'min-h-[48px]' : 'min-h-[60px]'
                    } px-3.5 md:px-4 transition cursor-pointer ${
                      isSelected
                        ? 'bg-elevated border-l-2 border-accent'
                        : 'hover:bg-surface'
                    }`}
                  >
                    <div className="flex items-center gap-3 flex-1 md:flex-none md:w-72 py-2 pr-3 md:border-r border-white/10 min-w-0">
                      {prefs.showChannelNumbers && (
                        <span
                          className={`text-xs font-mono tabular-nums w-7 text-right shrink-0 ${
                            isSelected ? 'text-accent font-bold' : 'text-muted'
                          }`}
                        >
                          {group.num}
                        </span>
                      )}
                      <div className="w-10 h-8 rounded-[6px] bg-canvas border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                        {group.logo && !locked ? (
                          <img src={group.logo} alt={group.cleanName} loading="lazy" className="w-full h-full object-contain p-1" />
                        ) : locked ? (
                          <LockSimple size={15} weight="fill" className="text-live" />
                        ) : (
                          <Television size={15} weight="regular" className="text-muted" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className={`text-[13px] font-semibold truncate ${isSelected ? 'text-accent' : 'text-ink'}`}>
                            {group.cleanName}
                          </p>
                          {group.variants.length > 1 && (
                            <span className="shrink-0 text-[10px] font-semibold text-muted tabular-nums">
                              {group.variants.length}x
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted truncate">
                          {locked
                            ? 'Bloqueado por PIN Parental'
                            : liveProg && prefs.viewMode === 'compact'
                              ? liveProg.title
                              : group.categoryName}
                        </p>
                        {liveProg && prefs.showEpgProgress && prefs.viewMode === 'compact' && (
                          <div className="mt-1 w-40 h-[2px] bg-white/15 rounded-full overflow-hidden">
                            <div className="h-full bg-accent" style={{ width: `${livePct}%` }} />
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleGroupClick(group, true);
                        }}
                        aria-label={`Assistir ${group.cleanName}`}
                        className="md:hidden w-8 h-8 rounded-[8px] bg-elevated text-accent flex items-center justify-center shrink-0"
                      >
                        {locked ? <LockSimple size={14} weight="fill" /> : <Play size={14} weight="fill" />}
                      </button>
                    </div>

                    {prefs.viewMode === 'epg' && (
                      <div className="hidden md:flex flex-1 relative py-1.5 pl-3 items-center gap-1.5 overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 w-px bg-accent/60 pointer-events-none z-10"
                          style={{ left: `${nowMarkerPct}%` }}
                        />
                        {chPrograms.length > 0 ? (
                          chPrograms.slice(0, 4).map((prog) => {
                            const isNow = prog.start <= now && prog.end >= now;
                            return (
                              <div
                                key={prog.id}
                                className={`flex-1 min-w-[140px] px-3 py-1.5 rounded-[8px] border text-left truncate ${
                                  isNow
                                    ? 'bg-elevated border-white/15 text-ink'
                                    : 'bg-surface border-white/[0.06] text-muted'
                                }`}
                              >
                                <p className="text-xs font-medium truncate">{prog.title}</p>
                                <p className="text-[10px] opacity-75 font-mono tabular-nums">
                                  {formatClock(prog.start)} – {formatClock(prog.end)}
                                </p>
                              </div>
                            );
                          })
                        ) : (
                          <div className="flex-1 px-3 py-1.5 rounded-[8px] bg-surface border border-white/[0.06] text-xs text-muted flex items-center justify-between">
                            <span className="truncate">{locked ? 'Conteúdo protegido por PIN' : 'Sem guia EPG carregado'}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {groupedChannels.length > visibleLimit && (
            <div className="p-4 text-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 100)}
                className="px-5 py-2.5 rounded-[8px] bg-surface hover:bg-elevated border border-white/10 text-xs font-semibold text-ink cursor-pointer"
              >
                Carregar mais canais ({groupedChannels.length - visibleLimit} restantes)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
