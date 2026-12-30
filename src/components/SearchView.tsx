import React, { useEffect, useMemo, useState } from 'react';
import {
  Broadcast,
  ClockCounterClockwise,
  FilmSlate,
  MagnifyingGlass,
  MonitorPlay,
  Play,
  Star,
  Television,
  Trash,
  X,
} from '@phosphor-icons/react';
import type { EpgProgram, GroupedVod, LiveChannel, SeriesItem, VodItem } from '../types/media';
import { groupSeriesItems, groupVodItems, smartMatch } from '../utils/dedupe';
import { getLongPressCardProps } from '../utils/tvContextMenu';
import { loadSearchHistory, saveSearchHistory } from '../services/storage';

interface SearchViewProps {
  profileId: string;
  channels: LiveChannel[];
  movies: VodItem[];
  series: SeriesItem[];
  epgByChannel?: Record<string, EpgProgram[]>;
  groupDuplicates: boolean;
  onPlayChannel: (ch: LiveChannel) => void;
  onOpenMovie: (movieGroup: GroupedVod) => void;
  onOpenSeries: (series: SeriesItem) => void;
}

export const SearchView: React.FC<SearchViewProps> = ({
  profileId,
  channels,
  movies,
  series,
  epgByChannel = {},
  groupDuplicates,
  onPlayChannel,
  onOpenMovie,
  onOpenSeries,
}) => {
  const [query, setQuery] = useState('');
  const [recentQueries, setRecentQueries] = useState<string[]>(() => loadSearchHistory(profileId));

  useEffect(() => {
    setRecentQueries(loadSearchHistory(profileId));
    setQuery('');
  }, [profileId]);

  const saveQueryToHistory = (q: string) => {
    const clean = q.trim();
    if (clean.length < 2) return;
    setRecentQueries((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      saveSearchHistory(next, profileId);
      return next;
    });
  };

  const results = useMemo(() => {
    const q = query.trim();
    const matchedMovies = groupVodItems(
      q ? movies.filter((m) => smartMatch(`${m.name} ${m.categoryName}`, q)) : movies.slice(0, 18),
      groupDuplicates
    ).slice(0, 24);

    const matchedSeries = groupSeriesItems(
      q ? series.filter((s) => smartMatch(`${s.name} ${s.categoryName} ${s.genre || ''}`, q)) : series.slice(0, 18),
      groupDuplicates
    ).slice(0, 24);

    const matchedChannels = (
      q ? channels.filter((c) => smartMatch(`${c.name} ${c.categoryName}`, q)) : channels.slice(0, 12)
    ).slice(0, 24);

    const matchedPrograms: { program: EpgProgram; channel: LiveChannel }[] = [];
    if (q.length >= 2) {
      const channelByEpg = new Map<string, LiveChannel>();
      for (const ch of channels) {
        if (ch.epgChannelId) channelByEpg.set(ch.epgChannelId, ch);
        channelByEpg.set(ch.id, ch);
      }
      for (const [epgKey, list] of Object.entries(epgByChannel)) {
        const ch = channelByEpg.get(epgKey);
        if (!ch) continue;
        for (const p of list) {
          if (smartMatch(`${p.title} ${p.description || ''}`, q)) {
            matchedPrograms.push({ program: p, channel: ch });
            if (matchedPrograms.length >= 12) break;
          }
        }
        if (matchedPrograms.length >= 12) break;
      }
    }

    return { matchedMovies, matchedSeries, matchedChannels, matchedPrograms };
  }, [query, movies, series, channels, epgByChannel, groupDuplicates]);

  return (
    <div data-tv-zone="content" className="flex-1 flex flex-col min-h-0 overflow-y-auto bg-canvas px-5 sm:px-10 lg:px-14 py-6">
      {/* Search Bar */}
      <div className="max-w-2xl mb-6">
        <div className="relative flex items-center">
          <MagnifyingGlass size={20} weight="regular" className="text-muted absolute left-4 pointer-events-none" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveQueryToHistory(query);
            }}
            placeholder="Buscar canais, filmes, séries ou programação..."
            className="w-full pl-12 pr-10 py-3.5 rounded-[10px] bg-surface border border-white/10 text-base text-ink placeholder-muted"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 p-1.5 rounded-[6px] text-muted hover:text-ink hover:bg-white/10 cursor-pointer"
            >
              <X size={16} weight="bold" />
            </button>
          )}
        </div>

        {/* Recent Searches */}
        {!query.trim() && recentQueries.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] text-muted">
              <ClockCounterClockwise size={13} weight="regular" />
              Recentes:
            </span>
            {recentQueries.map((rq) => (
              <button
                key={rq}
                type="button"
                onClick={() => setQuery(rq)}
                className="px-2.5 py-1 rounded-[6px] bg-surface hover:bg-elevated border border-white/10 text-xs text-ink cursor-pointer"
              >
                {rq}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setRecentQueries([]);
                saveSearchHistory([], profileId);
              }}
              className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-live ml-1 cursor-pointer"
            >
              <Trash size={12} weight="regular" />
              Limpar
            </button>
          </div>
        )}
      </div>

      {/* EPG Programs */}
      {results.matchedPrograms.length > 0 && (
        <section className="mb-8">
          <h2 className="font-display text-[18px] font-semibold text-ink mb-3.5 flex items-center gap-2">
            <Broadcast size={18} weight="regular" className="text-live" />
            Na programação ({results.matchedPrograms.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {results.matchedPrograms.map(({ program, channel }) => (
              <button
                key={`${channel.id}-${program.id}`}
                type="button"
                data-focusable="true"
                onClick={() => {
                  saveQueryToHistory(query);
                  onPlayChannel(channel);
                }}
                className="p-3.5 rounded-[10px] bg-surface hover:bg-elevated border border-white/10 text-left cursor-pointer"
              >
                <p className="text-[14px] font-semibold text-ink truncate">{program.title}</p>
                <p className="text-[12px] text-muted truncate mt-0.5 tabular-nums">
                  {channel.name} • {new Date(program.start).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Movies */}
      {results.matchedMovies.length > 0 && (
        <section className="mb-8">
          <h2 className="font-display text-[18px] font-semibold text-ink mb-3.5">
            Filmes ({results.matchedMovies.length})
          </h2>
          <div data-tv-rail="horizontal" className="flex gap-5 overflow-x-auto no-scrollbar py-4 -my-3 px-5 -mx-5">
            {results.matchedMovies.map((g) => (
              <button
                key={g.groupKey}
                type="button"
                data-focusable="true"
                {...getLongPressCardProps({
                  kind: 'movie',
                  id: g.variants[0]?.item.id || g.groupKey,
                  title: g.cleanTitle,
                  subtitle: g.categoryName,
                  year: g.year,
                  rating: g.rating,
                  poster: g.poster,
                  movieGroup: g,
                  onOpenDetails: () => {
                    saveQueryToHistory(query);
                    onOpenMovie(g);
                  },
                })}
                onClick={() => {
                  saveQueryToHistory(query);
                  onOpenMovie(g);
                }}
                className="snap-start w-36 sm:w-40 shrink-0 text-left rounded-[10px] cursor-pointer"
              >
                <div className="relative aspect-[2/3] w-full rounded-[10px] bg-surface overflow-hidden">
                  {g.poster ? (
                    <img src={g.poster} alt={g.cleanTitle} loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-elevated text-muted">
                      <FilmSlate size={26} weight="regular" />
                    </div>
                  )}
                  {g.variants.length > 1 && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-[5px] bg-canvas/85 border border-white/15 text-[10px] font-semibold text-accent tabular-nums">
                      {g.variants.length}x
                    </span>
                  )}
                  {g.rating && parseFloat(g.rating) > 0 && (
                    <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[5px] bg-canvas/85 border border-white/15 text-ink text-[10px] font-semibold tabular-nums">
                      <Star size={9} weight="fill" className="text-amber-400" />
                      {parseFloat(g.rating).toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="pt-2.5 px-0.5">
                  <p className="text-[14px] font-semibold text-ink truncate">{g.cleanTitle}</p>
                  <p className="text-[12px] text-muted truncate mt-0.5 tabular-nums">
                    {g.year || g.categoryName}
                    {g.variants.length > 1 ? ` • ${g.variants.length} versões` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Series */}
      {results.matchedSeries.length > 0 && (
        <section className="mb-8">
          <h2 className="font-display text-[18px] font-semibold text-ink mb-3.5">
            Séries ({results.matchedSeries.length})
          </h2>
          <div data-tv-rail="horizontal" className="flex gap-5 overflow-x-auto no-scrollbar py-4 -my-3 px-5 -mx-5">
            {results.matchedSeries.map((s) => (
              <button
                key={s.id}
                type="button"
                data-focusable="true"
                {...getLongPressCardProps({
                  kind: 'series',
                  id: s.id,
                  title: s.name,
                  subtitle: s.genre || s.categoryName,
                  year: s.year,
                  rating: s.rating,
                  poster: s.poster,
                  seriesItem: s,
                })}
                onClick={() => {
                  saveQueryToHistory(query);
                  onOpenSeries(s);
                }}
                className="snap-start w-36 sm:w-40 shrink-0 text-left rounded-[10px] cursor-pointer"
              >
                <div className="relative aspect-[2/3] w-full rounded-[10px] bg-surface overflow-hidden">
                  {s.poster ? (
                    <img src={s.poster} alt={s.name} loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-elevated text-muted">
                      <MonitorPlay size={26} weight="regular" />
                    </div>
                  )}
                  {s.rating && parseFloat(s.rating) > 0 && (
                    <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[5px] bg-canvas/85 border border-white/15 text-ink text-[10px] font-semibold tabular-nums">
                      <Star size={9} weight="fill" className="text-amber-400" />
                      {parseFloat(s.rating).toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="pt-2.5 px-0.5">
                  <p className="text-[14px] font-semibold text-ink truncate">{s.name}</p>
                  <p className="text-[12px] text-muted truncate mt-0.5 tabular-nums">{s.year || s.categoryName}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Live Channels */}
      {results.matchedChannels.length > 0 && (
        <section className="mb-6">
          <h2 className="font-display text-[18px] font-semibold text-ink mb-3.5">
            Canais ao vivo ({results.matchedChannels.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {results.matchedChannels.map((ch) => (
              <button
                key={ch.id}
                type="button"
                data-focusable="true"
                {...getLongPressCardProps({
                  kind: 'live',
                  id: ch.id,
                  title: ch.name,
                  subtitle: ch.categoryName,
                  poster: ch.logo,
                  liveChannel: ch,
                })}
                onClick={() => {
                  saveQueryToHistory(query);
                  onPlayChannel(ch);
                }}
                className="flex items-center gap-3 p-3.5 rounded-[10px] bg-surface hover:bg-elevated border border-white/10 text-left cursor-pointer"
              >
                <div className="w-11 h-9 rounded-[6px] bg-canvas border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                  {ch.logo ? (
                    <img src={ch.logo} alt={ch.name} className="w-full h-full object-contain p-1" />
                  ) : (
                    <Television size={17} weight="regular" className="text-muted" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-ink truncate">{ch.name}</p>
                  <p className="text-[11px] text-muted truncate">{ch.categoryName}</p>
                </div>
                <Play size={15} weight="fill" className="text-accent shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {results.matchedMovies.length === 0 &&
        results.matchedSeries.length === 0 &&
        results.matchedChannels.length === 0 &&
        results.matchedPrograms.length === 0 && (
          <div className="py-16 text-center text-muted">
            <p className="text-sm text-ink">Nenhum resultado encontrado para &ldquo;{query}&rdquo;.</p>
          </div>
        )}
    </div>
  );
};
