import React, { useMemo, useState } from 'react';
import { Clapperboard, Film, Play, Search, Tv, X } from 'lucide-react';
import type { LiveChannel, SeriesItem, VodItem } from '../types/media';
import { groupVodItems, smartMatch } from '../utils/dedupe';

interface SearchViewProps {
  channels: LiveChannel[];
  movies: VodItem[];
  series: SeriesItem[];
  groupDuplicates: boolean;
  onPlayChannel: (ch: LiveChannel) => void;
  onPlayMovie: (movie: VodItem) => void;
  onOpenSeries: (series: SeriesItem) => void;
}

export const SearchView: React.FC<SearchViewProps> = ({
  channels,
  movies,
  series,
  groupDuplicates,
  onPlayChannel,
  onPlayMovie,
  onOpenSeries,
}) => {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim();
    const matchedMovies = groupVodItems(
      q ? movies.filter((m) => smartMatch(`${m.name} ${m.categoryName}`, q)) : movies.slice(0, 18),
      groupDuplicates
    ).slice(0, 24);

    const matchedSeries = (
      q ? series.filter((s) => smartMatch(`${s.name} ${s.categoryName} ${s.genre || ''}`, q)) : series.slice(0, 12)
    ).slice(0, 24);

    const matchedChannels = (
      q ? channels.filter((c) => smartMatch(`${c.name} ${c.categoryName}`, q)) : channels.slice(0, 12)
    ).slice(0, 24);

    return { matchedMovies, matchedSeries, matchedChannels };
  }, [query, movies, series, channels, groupDuplicates]);

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-4 sm:p-6">
      {/* Frosted Glass Search Bar */}
      <div className="max-w-3xl mb-6 sm:mb-8">
        <div className="relative flex items-center">
          <Search className="w-5 h-5 accent-text absolute left-4 pointer-events-none" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar canais, filmes ou séries..."
            className="w-full pl-12 pr-10 py-3.5 sm:py-4 rounded-2xl glass-surface text-base text-white placeholder-slate-400 shadow-xl transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Movies Carousel */}
      {results.matchedMovies.length > 0 && (
        <section className="mb-7">
          <h2 className="font-display text-sm font-bold text-slate-200 mb-3 flex items-center gap-2">
            <Film className="w-4 h-4 accent-text" />
            Filmes ({results.matchedMovies.length})
          </h2>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 snap-x">
            {results.matchedMovies.map((g) => (
              <button
                key={g.groupKey}
                type="button"
                onClick={() => onPlayMovie(g.variants[0].item)}
                className="poster-card snap-start w-32 sm:w-36 shrink-0 group text-left rounded-2xl overflow-hidden bg-[#0e1422] border border-white/[0.07] cursor-pointer"
              >
                <div className="aspect-[2/3] bg-[#131b2c] relative overflow-hidden">
                  {g.poster ? (
                    <img
                      src={g.poster}
                      alt={g.cleanTitle}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-600">
                      <Film className="w-7 h-7" />
                    </div>
                  )}
                  {g.variants.length > 1 && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md accent-bg text-[10px] text-white font-bold">
                      {g.variants.length}x
                    </span>
                  )}
                </div>
                <div className="p-2">
                  <p className="text-xs font-semibold text-slate-100 truncate">{g.cleanTitle}</p>
                  <p className="text-[10px] text-slate-500 truncate tabular-nums">{g.year || g.categoryName}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Series Carousel */}
      {results.matchedSeries.length > 0 && (
        <section className="mb-7">
          <h2 className="font-display text-sm font-bold text-slate-200 mb-3 flex items-center gap-2">
            <Clapperboard className="w-4 h-4 accent-text" />
            Séries ({results.matchedSeries.length})
          </h2>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 snap-x">
            {results.matchedSeries.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onOpenSeries(s)}
                className="poster-card snap-start w-32 sm:w-36 shrink-0 group text-left rounded-2xl overflow-hidden bg-[#0e1422] border border-white/[0.07] cursor-pointer"
              >
                <div className="aspect-[2/3] bg-[#131b2c] relative overflow-hidden">
                  {s.poster ? (
                    <img
                      src={s.poster}
                      alt={s.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-600">
                      <Clapperboard className="w-7 h-7" />
                    </div>
                  )}
                </div>
                <div className="p-2">
                  <p className="text-xs font-semibold text-slate-100 truncate">{s.name}</p>
                  <p className="text-[10px] text-slate-500 truncate tabular-nums">{s.year || s.categoryName}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Channels Grid */}
      {results.matchedChannels.length > 0 && (
        <section className="mb-4">
          <h2 className="font-display text-sm font-bold text-slate-200 mb-3 flex items-center gap-2">
            <Tv className="w-4 h-4 accent-text" />
            Canais ao Vivo ({results.matchedChannels.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
            {results.matchedChannels.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => onPlayChannel(ch)}
                className="flex items-center gap-3 p-3 rounded-2xl bg-[#0e1422] border border-white/[0.07] hover:border-white/20 hover:bg-white/[0.05] active:scale-[0.98] text-left transition cursor-pointer"
              >
                <div className="w-12 h-9 rounded-xl bg-[#131b2c] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                  {ch.logo ? (
                    <img src={ch.logo} alt={ch.name} className="w-full h-full object-contain p-1" />
                  ) : (
                    <Tv className="w-4 h-4 text-slate-500" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white truncate">{ch.name}</p>
                  <p className="text-[10px] text-slate-500 truncate">{ch.categoryName}</p>
                </div>
                <Play className="w-4 h-4 accent-text shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {results.matchedMovies.length === 0 &&
        results.matchedSeries.length === 0 &&
        results.matchedChannels.length === 0 && (
          <div className="py-16 text-center text-slate-500">
            <p className="text-sm text-slate-300">Nenhum resultado encontrado para &ldquo;{query}&rdquo;.</p>
          </div>
        )}
    </div>
  );
};
