import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowsOutSimple,
  Broadcast,
  CaretDown,
  CaretUp,
  ClockCounterClockwise,
  Columns,
  Heart,
  LockSimple,
  MagnifyingGlass,
  Play,
  SlidersHorizontal,
  Stack,
  Star,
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
  PlayerBufferMode,
  PlaylistSource,
} from '../types/media';
import { VideoSurface } from './VideoSurface';
import { FEATURE_FLAGS } from '../config/featureFlags';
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
  playerEngine?: 'hls_mpegts' | 'shaka';
  bufferMode?: PlayerBufferMode;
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

function getNextProgram(
  programs: EpgProgram[] | undefined,
  current: EpgProgram | null,
  now: number
): EpgProgram | null {
  if (!programs || programs.length === 0) return null;
  if (current) {
    const afterCurrent = programs.find((p) => p.id !== current.id && p.start >= current.end - 60000);
    if (afterCurrent) return afterCurrent;
  }
  return programs.find((p) => p.start > now) || null;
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
  playerEngine = 'hls_mpegts',
  bufferMode = 'normal',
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
  const [debouncedPreviewChannel, setDebouncedPreviewChannel] = useState<LiveChannel | null>(
    () => selectedChannel
  );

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

  // Debounce inline Live TV preview stream by 380ms so rapid D-Pad scrolling never spawns multiple HLS/TS decoders
  useEffect(() => {
    if (!activeChannel) {
      setDebouncedPreviewChannel(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedPreviewChannel(activeChannel);
    }, 380);
    return () => window.clearTimeout(timer);
  }, [activeChannel?.id, activeChannel]);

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
  const nextProgram = getNextProgram(activeEpgList, currentProgram, now);

  const activeQualityTag = useMemo(() => {
    if (!activeChannel || !activeGroup) return '';
    const v = activeGroup.variants.find((item) => item.channel.id === activeChannel.id);
    if (v?.tags && v.tags.length > 0) return v.tags[0].toUpperCase();
    const upper = activeChannel.name.toUpperCase();
    if (upper.includes('4K') || upper.includes('UHD')) return '4K';
    if (upper.includes('FHD') || upper.includes('1080')) return 'FHD';
    if (upper.includes('HD')) return 'HD';
    return '';
  }, [activeChannel, activeGroup]);

  const progressPct = currentProgram
    ? Math.max(0, Math.min(100, ((now - currentProgram.start) / Math.max(1, currentProgram.end - currentProgram.start)) * 100))
    : 0;
  const remainingMins = currentProgram ? Math.max(0, Math.round((currentProgram.end - now) / 60000)) : null;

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
      {/* ===================================================================== */}
      {/* COLUMN 1: CLEAN MINIMAL CATEGORIES SIDEBAR (10-Foot TV Navigation)    */}
      {/* ===================================================================== */}
      <aside
        data-tv-zone="categories"
        className="flex w-48 xl:w-52 shrink-0 bg-canvas border-r border-white/[0.06] flex-col min-h-0"
      >
        {playlists.length > 1 && (
          <div className="px-3 pt-3 pb-2 border-b border-white/[0.06]">
            <button
              type="button"
              onClick={() => setPlaylistsOpen((v) => !v)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-surface border border-white/[0.08] text-xs font-medium text-ink transition hover:border-white/20 cursor-pointer"
            >
              <span className="truncate">
                {playlists.find((p) => p.id === activePlaylistId)?.name || 'Playlist ativa'}
              </span>
              {playlistsOpen ? <CaretUp size={13} weight="bold" /> : <CaretDown size={13} weight="bold" />}
            </button>

            {playlistsOpen && (
              <div className="mt-1.5 space-y-0.5">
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
                        ? 'bg-accent/14 text-accent font-semibold'
                        : 'text-muted hover:text-ink hover:bg-white/[0.03]'
                    }`}
                  >
                    {pl.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto no-scrollbar px-2.5 py-3 space-y-1">
          <button
            type="button"
            data-tv-active={selectedCat === '__fav__' ? 'true' : undefined}
            onClick={() => setSelectedCat('__fav__')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] transition cursor-pointer ${
              selectedCat === '__fav__'
                ? 'bg-accent/14 text-accent font-semibold'
                : 'text-muted hover:text-ink hover:bg-white/[0.04] font-medium'
            }`}
          >
            <span className="truncate">Favoritos</span>
            {favCount > 0 && (
              <span className={`text-[11px] font-mono-meta ${selectedCat === '__fav__' ? 'text-accent' : 'opacity-55'}`}>
                {favCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-tv-active={selectedCat === '__all__' ? 'true' : undefined}
            onClick={() => {
              setSelectedCat('__all__');
              setVisibleLimit(80);
            }}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] transition cursor-pointer ${
              selectedCat === '__all__'
                ? 'bg-accent/14 text-accent font-semibold'
                : 'text-muted hover:text-ink hover:bg-white/[0.04] font-medium'
            }`}
          >
            <span className="truncate">Todos os canais</span>
            <span className={`text-[11px] font-mono-meta ${selectedCat === '__all__' ? 'text-accent' : 'opacity-55'}`}>
              {channels.length}
            </span>
          </button>

          {histCount > 0 && (
            <button
              type="button"
              data-tv-active={selectedCat === '__hist__' ? 'true' : undefined}
              onClick={() => setSelectedCat('__hist__')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] transition cursor-pointer ${
                selectedCat === '__hist__'
                  ? 'bg-accent/14 text-accent font-semibold'
                  : 'text-muted hover:text-ink hover:bg-white/[0.04] font-medium'
              }`}
            >
              <span className="truncate">Recentes</span>
              <span className={`text-[11px] font-mono-meta ${selectedCat === '__hist__' ? 'text-accent' : 'opacity-55'}`}>
                {histCount}
              </span>
            </button>
          )}

          <div className="my-2 h-px bg-white/[0.06] mx-2" />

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
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] transition cursor-pointer ${
                  active
                    ? 'bg-accent/14 text-accent font-semibold'
                    : 'text-muted hover:text-ink hover:bg-white/[0.04] font-medium'
                }`}
              >
                <span className="truncate text-left flex items-center gap-1.5 min-w-0">
                  {locked && <LockSimple size={12} weight="fill" className="text-live shrink-0" />}
                  <span className="truncate">{cat.name}</span>
                </span>
                <span className={`text-[11px] font-mono-meta ml-2 shrink-0 ${active ? 'text-accent' : 'opacity-50'}`}>
                  {cat.count}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* ===================================================================== */}
      {/* COLUMNS 2 & 3 WORKSPACE: EPG CARDS (CENTER) + LIVE STAGE (RIGHT)      */}
      {/* ===================================================================== */}
      <div data-tv-zone="content" className="flex-1 flex flex-row min-w-0 min-h-0 overflow-hidden">
        {/* COLUMN 2: SCROLLABLE EPG CHANNEL CARDS */}
        <div className="w-[48%] xl:w-[46%] shrink-0 border-r border-white/[0.06] flex flex-col min-h-0 bg-canvas">
          {/* Compact Search & Controls Bar */}
          <div className="shrink-0 px-3.5 py-2.5 border-b border-white/[0.06] flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <MagnifyingGlass size={13} weight="regular" className="text-muted absolute left-3 top-2.5" />
              <input
                type="text"
                value={channelQuery}
                onChange={(e) => setChannelQuery(e.target.value)}
                placeholder="Filtrar canal..."
                className="w-full pl-8 pr-3 py-1.5 rounded-full bg-surface border border-white/[0.08] text-xs text-ink placeholder-muted focus:border-accent focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={onToggleGroupDuplicates}
              title="Agrupar sinais duplicados"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-medium border transition cursor-pointer shrink-0 ${
                groupDuplicates
                  ? 'bg-accent/12 border-accent/45 text-accent'
                  : 'bg-surface border-white/[0.08] text-muted hover:text-ink'
              }`}
            >
              <Stack size={13} weight="regular" />
              <span className="hidden xl:inline">Sinais</span>
              {groupDuplicates && savedRowsCount > 0 && (
                <span className="text-[10px] font-mono-meta">-{savedRowsCount}</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setPrefsOpen((v) => !v)}
              title="Opções da TV ao Vivo"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-full border transition cursor-pointer shrink-0 ${
                prefsOpen
                  ? 'bg-accent text-accent-fg border-transparent'
                  : 'bg-surface border-white/[0.08] text-muted hover:text-ink'
              }`}
            >
              <SlidersHorizontal size={13} weight="regular" />
            </button>
          </div>

          {/* Inline Live TV Preferences Drawer */}
          {prefsOpen && (
            <div className="shrink-0 px-3.5 py-2.5 bg-surface/80 border-b border-white/[0.08] flex flex-wrap items-center gap-3 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="text-muted">Sinal:</span>
                {(['auto', '4k', 'fhd', 'hd', 'sd'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onUpdatePrefs({ preferredQuality: q })}
                    className={`px-2 py-0.5 rounded-full border uppercase cursor-pointer ${
                      prefs.preferredQuality === q
                        ? 'bg-accent text-accent-fg border-transparent font-bold'
                        : 'bg-elevated border-white/10 text-ink'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-1.5 text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.showChannelNumbers}
                  onChange={(e) => onUpdatePrefs({ showChannelNumbers: e.target.checked })}
                  className="w-3 h-3 accent-accent"
                />
                <span>Números</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.showEpgProgress}
                  onChange={(e) => onUpdatePrefs({ showEpgProgress: e.target.checked })}
                  className="w-3 h-3 accent-accent"
                />
                <span>Progresso EPG</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.autoPlayLastChannel}
                  onChange={(e) => onUpdatePrefs({ autoPlayLastChannel: e.target.checked })}
                  className="w-3 h-3 accent-accent"
                />
                <span>Auto-play</span>
              </label>
            </div>
          )}

          {/* Vertical EPG Channel Cards Stack */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-3.5 space-y-2.5">
            {groupedChannels.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-muted p-8 text-center">
                <Broadcast size={32} weight="regular" className="mb-2.5 opacity-40" />
                <p className="text-sm font-medium text-ink">Nenhum canal encontrado</p>
              </div>
            ) : (
              groupedChannels.slice(0, visibleLimit).map((group) => {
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
                  <button
                    key={group.groupKey}
                    type="button"
                    data-focusable="true"
                    data-tv-active={isSelected ? 'true' : undefined}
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
                    className={`w-full rounded-2xl border px-3.5 py-3 text-left flex items-center gap-3.5 transition cursor-pointer ${
                      isSelected
                        ? 'border-accent/90 bg-surface shadow-[0_0_0_1px_rgb(var(--accent-primary-rgb)/0.25),0_8px_24px_rgba(0,0,0,0.35)]'
                        : 'border-white/[0.07] bg-surface/45 hover:bg-surface/85 hover:border-white/[0.14]'
                    }`}
                  >
                    {/* Channel Logo Tile */}
                    <div
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center overflow-hidden shrink-0 ${
                        isSelected
                          ? 'bg-accent/12 border-accent/30'
                          : 'bg-elevated/80 border-white/[0.07]'
                      }`}
                    >
                      {group.logo && !locked ? (
                        <img
                          src={group.logo}
                          alt={group.cleanName}
                          loading="lazy"
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : locked ? (
                        <LockSimple size={17} weight="fill" className="text-live" />
                      ) : (
                        <Television
                          size={18}
                          weight="duotone"
                          className={isSelected ? 'text-accent' : 'text-muted'}
                        />
                      )}
                    </div>

                    {/* Channel Number · Name + Current EPG Program + Progress */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11.5px] font-mono-meta text-muted truncate">
                          {prefs.showChannelNumbers ? `${group.num} · ` : ''}
                          {group.cleanName}
                        </p>
                        {group.variants.length > 1 && (
                          <span className="shrink-0 text-[10px] font-mono-meta font-semibold text-accent/85 tabular-nums">
                            {group.variants.length}x
                          </span>
                        )}
                      </div>

                      <p className="mt-0.5 font-display text-[14px] font-bold text-ink truncate leading-snug">
                        {locked
                          ? 'Protegido por PIN Parental'
                          : liveProg
                            ? liveProg.title
                            : group.categoryName}
                      </p>

                      {prefs.showEpgProgress && (
                        <div className="mt-2 flex items-center gap-2.5">
                          {liveProg && (
                            <span className="text-[10.5px] font-mono-meta text-muted tabular-nums shrink-0">
                              {formatClock(liveProg.start)} - {formatClock(liveProg.end)}
                            </span>
                          )}
                          <div className="flex-1 h-[3px] rounded-full bg-white/[0.11] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isSelected ? 'bg-accent' : 'bg-white/30'
                              }`}
                              style={{ width: `${liveProg ? Math.max(6, livePct) : isSelected ? 100 : 0}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}

            {groupedChannels.length > visibleLimit && (
              <div className="pt-2 pb-4 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((n) => n + 100)}
                  className="px-5 py-2 rounded-full bg-surface hover:bg-elevated border border-white/[0.1] text-xs font-medium text-ink transition cursor-pointer"
                >
                  Carregar mais canais ({groupedChannels.length - visibleLimit} restantes)
                </button>
              </div>
            )}
          </div>
        </div>

        {/* COLUMN 3: LIVE PREVIEW PLAYER STAGE + EPG DETAILS + ACTIONS */}
        <div className="flex-1 min-w-0 overflow-y-auto no-scrollbar p-5 xl:p-6 flex flex-col gap-4 bg-canvas">
          {/* 16:9 Live Preview Player */}
          <div
            className="w-full aspect-video rounded-2xl overflow-hidden border border-white/[0.09] bg-black shrink-0 relative group cursor-pointer shadow-[0_16px_40px_rgba(0,0,0,0.48)]"
            onClick={() => activeChannel && onOpenFullscreen(activeChannel, activeGroup?.variants)}
          >
            {debouncedPreviewChannel ? (
              <>
                <VideoSurface
                  src={debouncedPreviewChannel.streamUrl}
                  fallbackSrc={debouncedPreviewChannel.fallbackUrl}
                  engine={playerEngine}
                  bufferMode={bufferMode}
                  isLive={true}
                  muted={false}
                  autoPlay={prefs.autoPlayLastChannel}
                />
                <div className="absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent text-accent-fg text-[10.5px] font-mono-meta font-bold tracking-wider uppercase shadow-lg pointer-events-none">
                  <span>AO VIVO{activeQualityTag ? ` · ${activeQualityTag}` : ''}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (activeChannel) onOpenFullscreen(activeChannel, activeGroup?.variants);
                  }}
                  className="absolute top-3 right-3 p-2 rounded-xl bg-canvas/80 hover:bg-canvas text-ink border border-white/12 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  title="Tela cheia"
                >
                  <ArrowsOutSimple size={16} weight="bold" />
                </button>
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-muted text-xs gap-2">
                <Television size={30} weight="duotone" className="opacity-45" />
                <span>{activeChannel ? 'Carregando prévia ao vivo...' : 'Selecione um canal ao lado'}</span>
              </div>
            )}
          </div>

          {/* Program Metadata, Synopsis, Next Up & Actions */}
          {activeChannel ? (
            <div className="flex flex-col gap-3.5">
              <div>
                <h1 className="font-display text-2xl xl:text-[26px] font-bold text-ink leading-tight tracking-tight">
                  {currentProgram ? currentProgram.title : activeGroup?.cleanName || activeChannel.name}
                </h1>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted tabular-nums">
                  {currentProgram ? (
                    <>
                      <span className="font-mono-meta text-ink/85">
                        {formatClock(currentProgram.start)} – {formatClock(currentProgram.end)}
                      </span>
                      {remainingMins !== null && <span>({remainingMins} min restantes)</span>}
                      <span className="opacity-40">·</span>
                    </>
                  ) : null}
                  <span className="text-accent font-medium">{activeGroup?.cleanName || activeChannel.name}</span>
                  <span className="opacity-40">·</span>
                  <span className="truncate">{activeChannel.categoryName}</span>
                </div>

                {currentProgram?.description && (
                  <p className="mt-3 text-[13px] text-muted/90 leading-relaxed line-clamp-3">
                    {currentProgram.description}
                  </p>
                )}

                {activeGroup && activeGroup.variants.length > 1 && (
                  <div className="mt-3 flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono-meta uppercase tracking-wider text-muted mr-1">
                      <WifiHigh size={13} weight="bold" className="text-accent" />
                      Sinal:
                    </span>
                    {activeGroup.variants.map((v) => {
                      const isActiveSignal = v.channel.id === activeChannel.id;
                      return (
                        <button
                          key={v.channel.id}
                          type="button"
                          onClick={() => onSelectChannel(v.channel)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                            isActiveSignal
                              ? 'bg-accent text-accent-fg border-transparent font-bold'
                              : 'bg-surface border-white/[0.1] text-ink hover:border-white/25'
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

              {/* Next Program Box ("A seguir") */}
              <div className="rounded-xl bg-surface/75 border border-white/[0.08] px-4 py-3 text-[13px] flex items-center gap-2 min-w-0">
                {nextProgram ? (
                  <>
                    <span className="text-muted shrink-0">A seguir:</span>
                    <span className="font-mono-meta font-semibold text-ink shrink-0">
                      {formatClock(nextProgram.start)}
                    </span>
                    <span className="text-muted shrink-0">·</span>
                    <span className="font-medium text-ink truncate">{nextProgram.title}</span>
                  </>
                ) : (
                  <>
                    <span className="text-muted shrink-0">Guia EPG:</span>
                    <span className="text-muted/85 truncate">
                      {currentProgram
                        ? `${Math.round(progressPct)}% concluído — sem próximo programa listado`
                        : 'Programação detalhada indisponível para este canal'}
                    </span>
                  </>
                )}
              </div>

              {/* Primary CTA Row */}
              <div className="flex items-center gap-2.5 flex-wrap pt-0.5">
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => onOpenFullscreen(activeChannel, activeGroup?.variants)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-accent-fg text-[13px] font-bold hover:brightness-105 transition cursor-pointer shadow-[0_6px_20px_rgb(var(--accent-primary-rgb)/0.3)]"
                >
                  <Play size={14} weight="fill" />
                  Assistir em Tela Cheia
                </button>

                {FEATURE_FLAGS.multiview && (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => onAddToMultiview(activeChannel)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-surface border border-white/[0.11] text-[13px] font-medium text-ink hover:border-white/25 transition cursor-pointer"
                  >
                    <Columns size={14} weight="regular" />
                    Multi-Tela
                  </button>
                )}

                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => onToggleFavorite(activeChannel.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-[13px] font-medium bg-surface border border-white/[0.11] text-ink hover:border-white/25 transition cursor-pointer"
                >
                  {favorites.has(activeChannel.id) ? (
                    <Heart size={14} weight="fill" className="text-live" />
                  ) : (
                    <Star size={14} weight="regular" className="text-muted" />
                  )}
                  {favorites.has(activeChannel.id) ? 'Favorito' : 'Favoritar'}
                </button>

                {previousChannel && previousChannel.id !== activeChannel.id && (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={onRecallPrevious}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-surface border border-white/[0.09] text-xs font-medium text-muted hover:text-ink hover:border-white/25 transition cursor-pointer"
                    title="Voltar ao canal anterior (R)"
                  >
                    <ClockCounterClockwise size={14} weight="regular" />
                    <span className="max-w-28 truncate">{previousChannel.name}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="text-sm text-muted">Selecione um canal livre ou desbloqueie via PIN.</div>
          )}
        </div>
      </div>
    </div>
  );
};
