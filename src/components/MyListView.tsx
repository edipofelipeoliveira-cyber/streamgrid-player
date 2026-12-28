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
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto bg-[#080D16] px-5 sm:px-10 lg:px-14 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 border-b border-white/10 pb-3">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`relative pb-2 text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer transition ${
              tab === 'history' ? 'text-[#F4F7FB]' : 'text-[#8996A8] hover:text-[#F4F7FB]'
            }`}
          >
            <ClockCounterClockwise size={16} weight="regular" />
            <span className="tabular-nums">Recentes ({history.length})</span>
            {tab === 'history' && <span className="absolute left-0 right-0 -bottom-3 h-[2px] bg-[#25DCC3]" />}
          </button>

          <button
            type="button"
            onClick={() => setTab('favorites')}
            className={`relative pb-2 text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer transition ${
              tab === 'favorites' ? 'text-[#F4F7FB]' : 'text-[#8996A8] hover:text-[#F4F7FB]'
            }`}
          >
            <Heart size={16} weight="regular" />
            <span className="tabular-nums">Favoritos ({totalFavs})</span>
            {tab === 'favorites' && <span className="absolute left-0 right-0 -bottom-3 h-[2px] bg-[#25DCC3]" />}
          </button>
        </div>

        {tab === 'history' && history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#101827] hover:bg-[#172235] border border-white/10 text-xs font-medium text-[#8996A8] hover:text-[#E5484D] transition cursor-pointer"
          >
            <Trash size={14} weight="regular" />
            Limpar histórico
          </button>
        )}
      </div>

      {tab === 'history' ? (
        history.length === 0 ? (
          <div className="py-20 text-center text-[#8996A8]">
            <ClockCounterClockwise size={36} weight="regular" className="mx-auto mb-3 opacity-40" />
            <p className="text-sm font-medium text-[#F4F7FB]">Seu histórico está vazio</p>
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
                  className="p-3.5 rounded-[10px] bg-[#101827] hover:bg-[#172235] border border-white/10 text-left cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-[8px] bg-[#080D16] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                      {entry.poster ? (
                        <img src={entry.poster} alt={entry.title} className="w-full h-full object-cover" />
                      ) : entry.mediaType === 'live' ? (
                        <Television size={20} weight="regular" className="text-[#8996A8]" />
                      ) : entry.mediaType === 'movie' ? (
                        <FilmSlate size={20} weight="regular" className="text-[#8996A8]" />
                      ) : (
                        <MonitorPlay size={20} weight="regular" className="text-[#8996A8]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] text-[#8996A8]">
                        {entry.mediaType === 'live' ? 'TV ao vivo' : entry.mediaType === 'movie' ? 'Filme' : 'Série'}
                      </span>
                      <p className="text-[14px] font-semibold text-[#F4F7FB] truncate mt-0.5">{entry.title}</p>
                      {entry.subtitle && <p className="text-[12px] text-[#8996A8] truncate">{entry.subtitle}</p>}
                    </div>
                    <Play size={15} weight="fill" className="text-[#25DCC3] shrink-0 mt-1" />
                  </div>
                  {pct > 0 && (
                    <div className="w-full h-[3px] rounded-full bg-white/15 overflow-hidden">
                      <div className="h-full bg-[#25DCC3]" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )
      ) : totalFavs === 0 ? (
        <div className="py-20 text-center text-[#8996A8]">
          <Heart size={36} weight="regular" className="mx-auto mb-3 opacity-40" />
          <p className="text-sm font-medium text-[#F4F7FB]">Nenhum favorito salvo ainda</p>
          <p className="text-xs mt-1">Salve canais, filmes ou séries em Minha Lista para acessar aqui.</p>
        </div>
      ) : (
        <div className="space-y-9 pb-8">
          {favChannels.length > 0 && (
            <section>
              <h3 className="font-display text-[18px] font-semibold text-[#F4F7FB] mb-3.5">
                Canais favoritos ({favChannels.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {favChannels.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-[10px] bg-[#101827] border border-white/10"
                  >
                    <button
                      type="button"
                      onClick={() => onPlayChannel(ch)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <Television size={18} weight="regular" className="text-[#25DCC3] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#F4F7FB] truncate">{ch.name}</p>
                        <p className="text-[12px] text-[#8996A8] truncate">{ch.categoryName}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ch.id)}
                      className="p-2 rounded-[8px] hover:bg-white/5 cursor-pointer"
                    >
                      <Heart size={16} weight="fill" className="text-[#E5484D]" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {favMovies.length > 0 && (
            <section>
              <h3 className="font-display text-[18px] font-semibold text-[#F4F7FB] mb-3.5">
                Filmes favoritos ({favMovies.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                {favMovies.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => onOpenMovie(m)}
                    className="text-left rounded-[10px] cursor-pointer"
                  >
                    <div className="aspect-[2/3] w-full rounded-[10px] bg-[#101827] overflow-hidden">
                      {m.poster ? (
                        <img src={m.poster} alt={m.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-[#172235] text-[#8996A8]">
                          <FilmSlate size={26} weight="regular" />
                        </div>
                      )}
                    </div>
                    <p className="pt-2 text-[14px] font-semibold text-[#F4F7FB] truncate">{m.name}</p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {favSeries.length > 0 && (
            <section>
              <h3 className="font-display text-[18px] font-semibold text-[#F4F7FB] mb-3.5">
                Séries favoritas ({favSeries.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                {favSeries.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => onOpenSeries(s)}
                    className="text-left rounded-[10px] cursor-pointer"
                  >
                    <div className="aspect-[2/3] w-full rounded-[10px] bg-[#101827] overflow-hidden">
                      {s.poster ? (
                        <img src={s.poster} alt={s.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-[#172235] text-[#8996A8]">
                          <MonitorPlay size={26} weight="regular" />
                        </div>
                      )}
                    </div>
                    <p className="pt-2 text-[14px] font-semibold text-[#F4F7FB] truncate">{s.name}</p>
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
