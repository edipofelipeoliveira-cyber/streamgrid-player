import React, { useState } from 'react';
import {
  ClockCounterClockwise,
  FilmSlate,
  Heart,
  MonitorPlay,
  Play,
  Television,
  Trash,
} from '@phosphor-icons/react';
import type { LiveChannel, SeriesItem, VodItem, WatchHistoryEntry } from '../types/media';
import { getLongPressCardProps } from '../utils/tvContextMenu';

interface MyListViewProps {
  channels: LiveChannel[];
  movies: VodItem[];
  series: SeriesItem[];
  favorites: Set<string>;
  history: WatchHistoryEntry[];
  onPlayChannel: (ch: LiveChannel) => void;
  onOpenMovie: (m: VodItem) => void;
  onOpenSeries: (s: SeriesItem) => void;
  onPlayHistoryEntry: (entry: WatchHistoryEntry) => void;
  onToggleFavorite: (id: string) => void;
  onClearHistory: () => void;
}

export const MyListView: React.FC<MyListViewProps> = ({
  channels,
  movies,
  series,
  favorites,
  history,
  onPlayChannel,
  onOpenMovie,
  onOpenSeries,
  onPlayHistoryEntry,
  onToggleFavorite,
  onClearHistory,
}) => {
  const [tab, setTab] = useState<'history' | 'favorites'>('history');

  const favChannels = channels.filter((c) => favorites.has(c.id));
  const favMovies = movies.filter((m) => favorites.has(m.id));
  const favSeries = series.filter((s) => favorites.has(s.id));
  const totalFavs = favChannels.length + favMovies.length + favSeries.length;

  return (
    <div data-tv-zone="content" className="flex-1 flex flex-col min-h-0 overflow-y-auto bg-canvas px-5 sm:px-10 lg:px-14 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 border-b border-white/10 pb-3">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`relative pb-2 text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer transition ${
              tab === 'history' ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            <ClockCounterClockwise size={16} weight="regular" />
            <span className="tabular-nums">Recentes ({history.length})</span>
            {tab === 'history' && <span className="absolute left-0 right-0 -bottom-3 h-[2px] bg-accent" />}
          </button>

          <button
            type="button"
            onClick={() => setTab('favorites')}
            className={`relative pb-2 text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer transition ${
              tab === 'favorites' ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            <Heart size={16} weight="regular" />
            <span className="tabular-nums">Favoritos ({totalFavs})</span>
            {tab === 'favorites' && <span className="absolute left-0 right-0 -bottom-3 h-[2px] bg-accent" />}
          </button>
        </div>

        {tab === 'history' && history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-surface hover:bg-elevated border border-white/10 text-xs font-medium text-muted hover:text-live transition cursor-pointer"
          >
            <Trash size={14} weight="regular" />
            Limpar histórico
          </button>
        )}
      </div>

      {tab === 'history' ? (
        history.length === 0 ? (
          <div className="py-20 text-center text-muted">
            <ClockCounterClockwise size={36} weight="regular" className="mx-auto mb-3 opacity-40" />
            <p className="text-sm font-medium text-ink">Seu histórico está vazio</p>
            <p className="text-xs mt-1">Tudo o que você assistir aparece aqui para retomar rapidamente.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {history.map((entry) => {
              const pct =
                entry.durationSec && entry.progressSec
                  ? Math.min(100, Math.round((entry.progressSec / entry.durationSec) * 100))
                  : 0;
              return (
                <button
                  key={`${entry.id}-${entry.watchedAt}`}
                  type="button"
                  data-focusable="true"
                  onClick={() => onPlayHistoryEntry(entry)}
                  className="p-3.5 rounded-[10px] bg-surface hover:bg-elevated border border-white/10 text-left cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-[8px] bg-canvas border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                      {entry.poster ? (
                        <img src={entry.poster} alt={entry.title} className="w-full h-full object-cover" />
                      ) : entry.mediaType === 'live' ? (
                        <Television size={20} weight="regular" className="text-muted" />
                      ) : entry.mediaType === 'movie' ? (
                        <FilmSlate size={20} weight="regular" className="text-muted" />
                      ) : (
                        <MonitorPlay size={20} weight="regular" className="text-muted" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] text-muted">
                        {entry.mediaType === 'live' ? 'TV ao vivo' : entry.mediaType === 'movie' ? 'Filme' : 'Série'}
                      </span>
                      <p className="text-[14px] font-semibold text-ink truncate mt-0.5">{entry.title}</p>
                      {entry.subtitle && <p className="text-[12px] text-muted truncate">{entry.subtitle}</p>}
                    </div>
                    <Play size={15} weight="fill" className="text-accent shrink-0 mt-1" />
                  </div>
                  {pct > 0 && (
                    <div className="w-full h-[3px] rounded-full bg-white/15 overflow-hidden">
                      <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )
      ) : totalFavs === 0 ? (
        <div className="py-20 text-center text-muted">
          <Heart size={36} weight="regular" className="mx-auto mb-3 opacity-40" />
          <p className="text-sm font-medium text-ink">Nenhum favorito salvo ainda</p>
          <p className="text-xs mt-1">Salve canais, filmes ou séries em Minha Lista para acessar aqui.</p>
        </div>
      ) : (
        <div className="space-y-9 pb-8">
          {favChannels.length > 0 && (
            <section>
              <h3 className="font-display text-[18px] font-semibold text-ink mb-3.5">
                Canais favoritos ({favChannels.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {favChannels.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-[10px] bg-surface border border-white/10"
                  >
                    <button
                      type="button"
                      onClick={() => onPlayChannel(ch)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <Television size={18} weight="regular" className="text-accent shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-ink truncate">{ch.name}</p>
                        <p className="text-[12px] text-muted truncate">{ch.categoryName}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ch.id)}
                      className="p-2 rounded-[8px] hover:bg-white/5 cursor-pointer"
                    >
                      <Heart size={16} weight="fill" className="text-live" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {favMovies.length > 0 && (
            <section>
              <h3 className="font-display text-[18px] font-semibold text-ink mb-3.5">
                Filmes favoritos ({favMovies.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                {favMovies.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-focusable="true"
                    {...getLongPressCardProps({
                      kind: 'movie',
                      id: m.id,
                      title: m.name,
                      subtitle: m.categoryName,
                      year: m.year,
                      rating: m.rating,
                      poster: m.poster,
                      onOpenDetails: () => onOpenMovie(m),
                    })}
                    onClick={() => onOpenMovie(m)}
                    className="text-left rounded-[10px] cursor-pointer"
                  >
                    <div className="aspect-[2/3] w-full rounded-[10px] bg-surface overflow-hidden">
                      {m.poster ? (
                        <img src={m.poster} alt={m.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-elevated text-muted">
                          <FilmSlate size={26} weight="regular" />
                        </div>
                      )}
                    </div>
                    <p className="pt-2 text-[14px] font-semibold text-ink truncate">{m.name}</p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {favSeries.length > 0 && (
            <section>
              <h3 className="font-display text-[18px] font-semibold text-ink mb-3.5">
                Séries favoritas ({favSeries.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                {favSeries.map((s) => (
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
                    onClick={() => onOpenSeries(s)}
                    className="text-left rounded-[10px] cursor-pointer"
                  >
                    <div className="aspect-[2/3] w-full rounded-[10px] bg-surface overflow-hidden">
                      {s.poster ? (
                        <img src={s.poster} alt={s.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-elevated text-muted">
                          <MonitorPlay size={26} weight="regular" />
                        </div>
                      )}
                    </div>
                    <p className="pt-2 text-[14px] font-semibold text-ink truncate">{s.name}</p>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
