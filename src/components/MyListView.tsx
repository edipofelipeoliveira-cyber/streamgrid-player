import React, { useState } from 'react';
import { Clapperboard, Film, Heart, History, Play, Trash2, Tv } from 'lucide-react';
import type { LiveChannel, SeriesItem, VodItem, WatchHistoryEntry } from '../types/media';

interface MyListViewProps {
  channels: LiveChannel[];
  movies: VodItem[];
  series: SeriesItem[];
  favorites: Set<string>;
  history: WatchHistoryEntry[];
  onPlayChannel: (ch: LiveChannel) => void;
  onPlayMovie: (m: VodItem) => void;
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
  onPlayMovie,
  onPlayHistoryEntry,
  onToggleFavorite,
  onClearHistory,
}) => {
  const [tab, setTab] = useState<'history' | 'favorites'>('history');

  const favChannels = channels.filter((c) => favorites.has(c.id));
  const favMovies = movies.filter((m) => favorites.has(m.id));
  const favSeries = series.filter((s) => favorites.has(s.id));

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="grid grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto glass-surface p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              tab === 'history' ? 'accent-bg text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            <span>Recentes ({history.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('favorites')}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              tab === 'favorites' ? 'accent-bg text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Heart className="w-4 h-4 shrink-0" />
            <span>Favoritos ({favChannels.length + favMovies.length + favSeries.length})</span>
          </button>
        </div>

        {tab === 'history' && history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 text-xs font-medium text-slate-300 hover:text-rose-200 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Limpar histórico
          </button>
        )}
      </div>

      {tab === 'history' ? (
        history.length === 0 ? (
          <div className="py-20 text-center text-slate-500">
            <History className="w-10 h-10 mx-auto mb-3 opacity-35" />
            <p className="text-sm font-medium text-slate-300">Seu histórico está vazio</p>
            <p className="text-xs mt-1">Tudo o que você assistir aparece aqui para retomar rapidamente.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {history.map((entry) => {
              const pct =
                entry.durationSec && entry.progressSec
                  ? Math.min(100, Math.round((entry.progressSec / entry.durationSec) * 100))
                  : 0;
              return (
                <button
                  key={`${entry.id}-${entry.watchedAt}`}
                  type="button"
                  onClick={() => onPlayHistoryEntry(entry)}
                  className="group p-3.5 rounded-2xl bg-[#0e1422] border border-white/[0.07] hover:border-white/25 active:scale-[0.98] text-left transition cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#131b2c] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                      {entry.poster ? (
                        <img src={entry.poster} alt={entry.title} className="w-full h-full object-cover" />
                      ) : entry.mediaType === 'live' ? (
                        <Tv className="w-5 h-5 accent-text" />
                      ) : entry.mediaType === 'movie' ? (
                        <Film className="w-5 h-5 accent-text" />
                      ) : (
                        <Clapperboard className="w-5 h-5 accent-text" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                        {entry.mediaType === 'live' ? 'TV ao Vivo' : entry.mediaType === 'movie' ? 'Filme' : 'Série'}
                      </span>
                      <p className="text-xs font-bold text-white truncate mt-0.5">{entry.title}</p>
                      {entry.subtitle && <p className="text-[11px] text-slate-400 truncate">{entry.subtitle}</p>}
                    </div>
                    <Play className="w-4 h-4 accent-text shrink-0 opacity-75 group-hover:opacity-100" />
                  </div>
                  {pct > 0 && (
                    <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full accent-bg rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )
      ) : favChannels.length + favMovies.length + favSeries.length === 0 ? (
        <div className="py-20 text-center text-slate-500">
          <Heart className="w-10 h-10 mx-auto mb-3 opacity-35" />
          <p className="text-sm font-medium text-slate-300">Nenhum favorito salvo ainda</p>
          <p className="text-xs mt-1">Toque no coração em qualquer canal, filme ou série para fixar aqui.</p>
        </div>
      ) : (
        <div className="space-y-8 pb-4">
          {favChannels.length > 0 && (
            <section>
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Canais Favoritos ({favChannels.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                {favChannels.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#0e1422] border border-white/[0.07]"
                  >
                    <button
                      type="button"
                      onClick={() => onPlayChannel(ch)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <Tv className="w-4 h-4 accent-text shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{ch.name}</p>
                        <p className="text-[10px] text-slate-500 truncate">{ch.categoryName}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ch.id)}
                      className="p-2 rounded-xl hover:bg-white/5 cursor-pointer"
                    >
                      <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {favMovies.length > 0 && (
            <section>
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Filmes Favoritos ({favMovies.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                {favMovies.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onPlayMovie(m)}
                    className="poster-card rounded-2xl overflow-hidden bg-[#0e1422] border border-white/[0.07] text-left cursor-pointer"
                  >
                    <div className="aspect-[2/3] bg-[#131b2c]">
                      {m.poster ? (
                        <img src={m.poster} alt={m.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-600">
                          <Film className="w-7 h-7" />
                        </div>
                      )}
                    </div>
                    <p className="p-2 text-xs font-semibold text-white truncate">{m.name}</p>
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
