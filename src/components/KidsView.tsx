import React, { useEffect, useMemo, useState } from 'react';
import {
  CircleNotch,
  FilmSlate,
  LockKey,
  LockKeyOpen,
  MagnifyingGlass,
  MonitorPlay,
  Play,
  RocketLaunch,
  ShieldCheck,
  SignOut,
  Smiley,
  Sparkle,
  Star,
  Television,
  X,
} from '@phosphor-icons/react';
import type { LiveChannel, SeriesEpisode, SeriesItem, VodItem } from '../types/media';
import { filterKidsCatalog } from '../utils/kidsFilter';
import { groupLiveChannels, groupVodItems, smartMatch } from '../utils/dedupe';
import { VistunoKidsLogo } from './VistunoKidsLogo';

interface KidsViewProps {
  channels: LiveChannel[];
  movies: VodItem[];
  series: SeriesItem[];
  groupDuplicates: boolean;
  parentalPin: string;
  kidsLocked: boolean;
  isKidsProfile?: boolean;
  onSaveParentalPin: (pin: string) => void;
  onSetKidsLocked: (locked: boolean) => void;
  onExitKids: () => void;
  onSwitchProfile?: () => void;
  onPlayChannel: (ch: LiveChannel) => void;
  onPlayMovie: (movie: VodItem, variantLabel?: string) => void;
  onLoadSeasons: (seriesItem: SeriesItem) => Promise<Record<number, SeriesEpisode[]>>;
  onPlayEpisode: (seriesItem: SeriesItem, ep: SeriesEpisode) => void;
}

type KidsTab = 'all' | 'movies' | 'series' | 'live';

export const KidsView: React.FC<KidsViewProps> = ({
  channels,
  movies,
  series,
  groupDuplicates,
  parentalPin,
  kidsLocked,
  isKidsProfile = false,
  onSaveParentalPin,
  onSetKidsLocked,
  onExitKids,
  onSwitchProfile,
  onPlayChannel,
  onPlayMovie,
  onLoadSeasons,
  onPlayEpisode,
}) => {
  const [tab, setTab] = useState<KidsTab>('all');
  const [query, setQuery] = useState('');
  const [heroIdx, setHeroIdx] = useState(0);

  // Built-in safe Kids Series episode drawer (child NEVER leaves Kids Mode!)
  const [openSeries, setOpenSeries] = useState<SeriesItem | null>(null);
  const [seriesSeasons, setSeriesSeasons] = useState<Record<number, SeriesEpisode[]>>({});
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [loadingSeries, setLoadingSeries] = useState(false);

  // Parental PIN modal state
  const [pinModal, setPinModal] = useState<'setup_and_lock' | 'unlock_exit' | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const isStrictlyLocked = kidsLocked || isKidsProfile;

  // Ultra-strict safe filter (zero adult/horror/violence/mixed-hub leaks)
  const { kidsChannels, kidsMovies, kidsSeries } = useMemo(
    () => filterKidsCatalog(channels, movies, series),
    [channels, movies, series]
  );

  const groupedKidsMovies = useMemo(() => {
    const grouped = groupVodItems(kidsMovies, groupDuplicates);
    if (!query.trim()) return grouped;
    return grouped.filter((m) => smartMatch(`${m.cleanTitle} ${m.categoryName}`, query));
  }, [kidsMovies, groupDuplicates, query]);

  const groupedKidsChannels = useMemo(() => {
    const grouped = groupLiveChannels(kidsChannels, groupDuplicates);
    if (!query.trim()) return grouped;
    return grouped.filter((c) => smartMatch(`${c.cleanName} ${c.categoryName}`, query));
  }, [kidsChannels, groupDuplicates, query]);

  const filteredKidsSeries = useMemo(() => {
    if (!query.trim()) return kidsSeries;
    return kidsSeries.filter((s) => smartMatch(`${s.name} ${s.categoryName}`, query));
  }, [kidsSeries, query]);

  const spotlightMovies = useMemo(() => {
    return groupedKidsMovies.filter((m) => Boolean(m.backdrop || m.poster)).slice(0, 6);
  }, [groupedKidsMovies]);

  useEffect(() => {
    if (spotlightMovies.length <= 1 || openSeries || pinModal) return;
    const t = window.setInterval(() => {
      setHeroIdx((i) => (i + 1) % spotlightMovies.length);
    }, 10000);
    return () => window.clearInterval(t);
  }, [spotlightMovies.length, openSeries, pinModal]);

  const activeSpotlight = spotlightMovies[heroIdx % Math.max(1, spotlightMovies.length)] || null;

  const handleOpenKidsSeries = async (s: SeriesItem) => {
    setOpenSeries(s);
    setLoadingSeries(true);
    setSeriesSeasons({});
    try {
      const seasons = await onLoadSeasons(s);
      setSeriesSeasons(seasons);
      const keys = Object.keys(seasons)
        .map(Number)
        .sort((a, b) => a - b);
      setSelectedSeason(keys[0] || 1);
    } catch {
      setSeriesSeasons({});
    } finally {
      setLoadingSeries(false);
    }
  };

  const handleExitRequest = () => {
    if (isStrictlyLocked && parentalPin) {
      setPinInput('');
      setPinError(null);
      setPinModal('unlock_exit');
    } else if (isKidsProfile && onSwitchProfile) {
      onSwitchProfile();
    } else {
      onExitKids();
    }
  };

  const handleLockClick = () => {
    setPinInput('');
    setPinError(null);
    if (kidsLocked) {
      setPinModal('unlock_exit');
    } else if (parentalPin) {
      onSetKidsLocked(true);
    } else {
      setPinModal('setup_and_lock');
    }
  };

  const appendDigit = (digit: string) => {
    setPinError(null);
    setPinInput((prev) => (prev.length < 4 ? prev + digit : prev));
  };

  const handlePinConfirm = () => {
    if (pinInput.length !== 4) {
      setPinError('Digite os 4 números do PIN.');
      return;
    }

    if (pinModal === 'setup_and_lock') {
      onSaveParentalPin(pinInput);
      onSetKidsLocked(true);
      setPinModal(null);
      setPinInput('');
      return;
    }

    if (pinInput !== parentalPin) {
      setPinError('PIN incorreto. Tente novamente.');
      setPinInput('');
      return;
    }

    if (pinModal === 'unlock_exit') {
      onSetKidsLocked(false);
      setPinModal(null);
      setPinInput('');
      if (isKidsProfile && onSwitchProfile) {
        onSwitchProfile();
      } else {
        onExitKids();
      }
    }
  };

  const totalKidsItems = groupedKidsMovies.length + filteredKidsSeries.length + groupedKidsChannels.length;

  const tabOptions: {
    id: KidsTab;
    label: string;
    count: number;
    icon: React.ReactNode;
    activeGrad: string;
  }[] = [
    {
      id: 'all',
      label: 'Tudo',
      count: totalKidsItems,
      icon: <Sparkle size={18} weight="fill" />,
      activeGrad: 'linear-gradient(135deg, #FFE14D 0%, #FF8A4C 100%)',
    },
    {
      id: 'movies',
      label: 'Desenhos & Filmes',
      count: groupedKidsMovies.length,
      icon: <FilmSlate size={18} weight="fill" />,
      activeGrad: 'linear-gradient(135deg, #25DCC3 0%, #38BDF8 100%)',
    },
    {
      id: 'series',
      label: 'Séries Kids',
      count: filteredKidsSeries.length,
      icon: <MonitorPlay size={18} weight="fill" />,
      activeGrad: 'linear-gradient(135deg, #FF6BB5 0%, #A855F7 100%)',
    },
    {
      id: 'live',
      label: 'Canais Infantis',
      count: groupedKidsChannels.length,
      icon: <RocketLaunch size={18} weight="fill" />,
      activeGrad: 'linear-gradient(135deg, #4ADE80 0%, #14B8A6 100%)',
    },
  ];

  const seasonNumbers = Object.keys(seriesSeasons)
    .map(Number)
    .sort((a, b) => a - b);
  const currentEpisodes = seriesSeasons[selectedSeason] || [];

  return (
    <div className="flex-1 flex flex-col min-h-0 kids-universe-bg overflow-hidden text-white relative">
      {/* STANDALONE KIDS APP TOP BAR (Completely separate from adult VISTUNO nav) */}
      <header className="shrink-0 px-4 sm:px-8 py-3.5 bg-[#0f1435]/75 backdrop-blur-xl border-b border-white/10 flex flex-wrap items-center justify-between gap-3 pt-safe z-20">
        <div className="flex items-center gap-3">
          <VistunoKidsLogo size="md" />
          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/30 text-emerald-200 text-[11px] font-bold">
            <ShieldCheck size={14} weight="fill" className="text-emerald-300" />
            {isStrictlyLocked ? 'Mundo Seguro Travado' : 'Filtro Infantil Rígido'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isStrictlyLocked && (
            <button
              type="button"
              data-focusable="true"
              onClick={handleLockClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition cursor-pointer"
            >
              <LockKey size={15} weight="fill" className="text-amber-300" />
              <span className="hidden sm:inline">Travar com PIN</span>
            </button>
          )}

          <button
            type="button"
            data-focusable="true"
            onClick={handleExitRequest}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold transition cursor-pointer shadow-lg"
            style={{
              background: isStrictlyLocked
                ? 'linear-gradient(135deg, #FBBF24 0%, #F97316 100%)'
                : 'linear-gradient(135deg, #25DCC3 0%, #38BDF8 100%)',
              color: '#0e1330',
            }}
          >
            {isStrictlyLocked ? <LockKeyOpen size={15} weight="fill" /> : <SignOut size={15} weight="bold" />}
            <span>{isStrictlyLocked ? 'Área dos Pais (Sair)' : 'Sair do Kids'}</span>
          </button>
        </div>
      </header>

      {/* PLAYFUL COLORFUL CATEGORY PILLS + SAFE SEARCH */}
      <div className="shrink-0 px-4 sm:px-8 py-3 bg-black/15 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3 z-10">
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-0.5">
          {tabOptions.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-focusable="true"
                onClick={() => setTab(item.id)}
                style={active ? { background: item.activeGrad, color: '#101538' } : undefined}
                className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-[13px] font-extrabold transition cursor-pointer shadow-md ${
                  active
                    ? ''
                    : 'bg-white/10 hover:bg-white/18 border border-white/15 text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold tabular-nums ${
                    active ? 'bg-black/15 text-[#101538]' : 'bg-black/25 text-white/85'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <MagnifyingGlass size={16} weight="bold" className="text-amber-300 absolute left-3.5 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Procurar desenho..."
            className="w-full pl-10 pr-8 py-2 rounded-full bg-white/12 border border-white/20 text-sm sm:text-xs text-white placeholder-white/60 focus:border-amber-300"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-2 text-white/70 hover:text-white cursor-pointer"
            >
              <X size={15} weight="bold" />
            </button>
          )}
        </div>
      </div>

      {/* KIDS CATALOG BODY */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-5 space-y-8 pb-12">
        {totalKidsItems === 0 ? (
          <div className="py-16 text-center max-w-md mx-auto space-y-4">
            <div
              className="w-20 h-20 rounded-3xl flex items-center justify-center mx-auto shadow-xl vistuno-kids-bob"
              style={{ background: 'linear-gradient(135deg, #FFE14D 0%, #FF6BB5 100%)' }}
            >
              <Smiley size={42} weight="fill" className="text-[#101538]" />
            </div>
            <h3 className="font-display text-xl font-extrabold text-white">
              Nenhum desenho infantil encontrado nesta lista
            </h3>
            <p className="text-xs text-white/75 leading-relaxed">
              O filtro rígido do VISTUNO KIDS bloqueia automaticamente qualquer conteúdo adulto, violento, terror ou misto e libera apenas canais, filmes e séries comprovadamente infantis.
            </p>
          </div>
        ) : (
          <>
            {/* COLORFUL KIDS HERO SPOTLIGHT */}
            {!query.trim() && (tab === 'all' || tab === 'movies') && activeSpotlight && (
              <section className="relative rounded-[24px] overflow-hidden border-2 border-white/15 shadow-2xl min-h-[210px] sm:min-h-[280px] flex items-end">
                {(activeSpotlight.backdrop || activeSpotlight.poster) && (
                  <img
                    key={activeSpotlight.groupKey}
                    src={activeSpotlight.backdrop || activeSpotlight.poster}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
                  />
                )}
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(95deg, rgba(16,22,59,0.95) 0%, rgba(16,22,59,0.72) 48%, rgba(255,107,181,0.18) 100%)',
                  }}
                />
                <div className="relative z-10 w-full p-5 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="max-w-xl space-y-2">
                    <span
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider text-[#101538]"
                      style={{ background: 'linear-gradient(135deg, #FFE14D 0%, #FF8A4C 100%)' }}
                    >
                      <Sparkle size={12} weight="fill" />
                      Destaque Kids
                    </span>
                    <h2 className="font-display text-2xl sm:text-4xl font-black text-white leading-tight drop-shadow">
                      {activeSpotlight.cleanTitle}
                    </h2>
                    <p className="text-xs sm:text-sm text-white/80 font-medium">
                      {activeSpotlight.year ? `${activeSpotlight.year} • ` : ''}
                      {activeSpotlight.categoryName}
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={() =>
                          onPlayMovie(activeSpotlight.variants[0].item, activeSpotlight.variants[0].label)
                        }
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-display text-sm font-black text-[#101538] shadow-xl hover:scale-[1.03] transition cursor-pointer"
                        style={{ background: 'linear-gradient(135deg, #FFE14D 0%, #25DCC3 100%)' }}
                      >
                        <Play size={17} weight="fill" />
                        Assistir agora!
                      </button>
                    </div>
                  </div>

                  {spotlightMovies.length > 1 && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {spotlightMovies.map((m, idx) => (
                        <button
                          key={m.groupKey}
                          type="button"
                          onClick={() => setHeroIdx(idx)}
                          aria-label={`Destaque ${idx + 1}`}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            idx === heroIdx % spotlightMovies.length
                              ? 'w-7 bg-amber-300'
                              : 'w-2 bg-white/35 hover:bg-white/60'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* KIDS LIVE CHANNELS */}
            {(tab === 'all' || tab === 'live') && groupedKidsChannels.length > 0 && (
              <section>
                <h2 className="font-display text-base sm:text-lg font-extrabold text-white mb-3.5 flex items-center gap-2.5">
                  <span
                    className="w-8 h-8 rounded-2xl flex items-center justify-center text-[#101538] shadow"
                    style={{ background: 'linear-gradient(135deg, #4ADE80 0%, #14B8A6 100%)' }}
                  >
                    <Television size={17} weight="fill" />
                  </span>
                  <span>Canais Infantis ao Vivo</span>
                  <span className="text-xs font-bold text-emerald-300 bg-emerald-400/15 px-2.5 py-0.5 rounded-full tabular-nums">
                    {groupedKidsChannels.length}
                  </span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                  {groupedKidsChannels.slice(0, 32).map((g) => (
                    <button
                      key={g.groupKey}
                      type="button"
                      data-focusable="true"
                      onClick={() => onPlayChannel(g.variants[0].channel)}
                      className="flex items-center gap-3.5 p-3.5 rounded-[20px] bg-white/[0.09] hover:bg-white/[0.16] border-2 border-white/10 hover:border-emerald-300 text-left transition cursor-pointer"
                    >
                      <div className="w-14 h-12 rounded-2xl bg-[#0b102c] border border-white/15 flex items-center justify-center overflow-hidden shrink-0">
                        {g.logo ? (
                          <img src={g.logo} alt={g.cleanName} className="w-full h-full object-contain p-1.5" />
                        ) : (
                          <Television size={22} weight="duotone" className="text-emerald-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold text-white truncate">{g.cleanName}</p>
                        <p className="text-[11px] text-emerald-200/85 truncate mt-0.5">
                          {g.variants.length > 1 ? `${g.variants.length} sinais` : 'Ao vivo agora'}
                        </p>
                      </div>
                      <span
                        className="w-9 h-9 rounded-full flex items-center justify-center text-[#101538] shrink-0 shadow"
                        style={{ background: 'linear-gradient(135deg, #4ADE80 0%, #25DCC3 100%)' }}
                      >
                        <Play size={15} weight="fill" className="ml-0.5" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* KIDS MOVIES & CARTOONS */}
            {(tab === 'all' || tab === 'movies') && groupedKidsMovies.length > 0 && (
              <section>
                <h2 className="font-display text-base sm:text-lg font-extrabold text-white mb-3.5 flex items-center gap-2.5">
                  <span
                    className="w-8 h-8 rounded-2xl flex items-center justify-center text-[#101538] shadow"
                    style={{ background: 'linear-gradient(135deg, #25DCC3 0%, #38BDF8 100%)' }}
                  >
                    <FilmSlate size={17} weight="fill" />
                  </span>
                  <span>Desenhos &amp; Filmes</span>
                  <span className="text-xs font-bold text-cyan-200 bg-cyan-400/15 px-2.5 py-0.5 rounded-full tabular-nums">
                    {groupedKidsMovies.length}
                  </span>
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                  {groupedKidsMovies.slice(0, 60).map((g) => (
                    <button
                      key={g.groupKey}
                      type="button"
                      data-focusable="true"
                      onClick={() => onPlayMovie(g.variants[0].item, g.variants[0].label)}
                      className="rounded-[20px] bg-white/[0.08] border-2 border-white/10 hover:border-amber-300 overflow-hidden text-left cursor-pointer group flex flex-col transition"
                    >
                      <div className="relative aspect-[2/3] w-full bg-[#1a2252] overflow-hidden">
                        {g.poster ? (
                          <img
                            src={g.poster}
                            alt={g.cleanTitle}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-amber-300">
                            <Sparkle size={34} weight="fill" className="opacity-70" />
                          </div>
                        )}
                        {g.rating && parseFloat(g.rating) > 0 && (
                          <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-black/75 text-amber-300 text-[10px] font-extrabold tabular-nums">
                            <Star size={10} weight="fill" />
                            {parseFloat(g.rating).toFixed(1)}
                          </span>
                        )}
                      </div>
                      <div className="p-3">
                        <p className="text-xs sm:text-[13px] font-extrabold text-white line-clamp-2 leading-snug">
                          {g.cleanTitle}
                        </p>
                        <p className="text-[10px] text-white/65 mt-1 truncate">{g.year || 'Infantil'}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* KIDS SERIES */}
            {(tab === 'all' || tab === 'series') && filteredKidsSeries.length > 0 && (
              <section>
                <h2 className="font-display text-base sm:text-lg font-extrabold text-white mb-3.5 flex items-center gap-2.5">
                  <span
                    className="w-8 h-8 rounded-2xl flex items-center justify-center text-[#101538] shadow"
                    style={{ background: 'linear-gradient(135deg, #FF6BB5 0%, #A855F7 100%)' }}
                  >
                    <MonitorPlay size={17} weight="fill" />
                  </span>
                  <span>Séries Kids</span>
                  <span className="text-xs font-bold text-pink-200 bg-pink-400/15 px-2.5 py-0.5 rounded-full tabular-nums">
                    {filteredKidsSeries.length}
                  </span>
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                  {filteredKidsSeries.slice(0, 48).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      data-focusable="true"
                      onClick={() => handleOpenKidsSeries(s)}
                      className="rounded-[20px] bg-white/[0.08] border-2 border-white/10 hover:border-pink-300 overflow-hidden text-left cursor-pointer group flex flex-col transition"
                    >
                      <div className="relative aspect-[2/3] w-full bg-[#1a2252] overflow-hidden">
                        {s.poster ? (
                          <img
                            src={s.poster}
                            alt={s.name}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-pink-300">
                            <MonitorPlay size={34} weight="fill" className="opacity-70" />
                          </div>
                        )}
                      </div>
                      <div className="p-3">
                        <p className="text-xs sm:text-[13px] font-extrabold text-white line-clamp-2 leading-snug">
                          {s.name}
                        </p>
                        <p className="text-[10px] text-white/65 mt-1 truncate">{s.year || 'Série Kids'}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* SAFE BUILT-IN KIDS SERIES EPISODE MODAL (Keeps child 100% inside the colorful Kids App!) */}
      {openSeries && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setOpenSeries(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[86vh] rounded-t-[24px] sm:rounded-[24px] bg-[#151b45] border-2 border-white/15 shadow-2xl overflow-hidden flex flex-col pb-safe sm:pb-0"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {openSeries.poster && (
                  <img
                    src={openSeries.poster}
                    alt={openSeries.name}
                    className="w-11 h-14 rounded-xl object-cover shrink-0 border border-white/15"
                  />
                )}
                <div className="min-w-0">
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-white truncate">
                    {openSeries.name}
                  </h3>
                  <p className="text-xs text-white/70 truncate">Escolha um episódio para assistir!</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenSeries(null)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={18} weight="bold" />
              </button>
            </div>

            {seasonNumbers.length > 1 && (
              <div className="px-5 py-2.5 border-b border-white/10 flex items-center gap-2 overflow-x-auto no-scrollbar">
                {seasonNumbers.map((sn) => (
                  <button
                    key={sn}
                    type="button"
                    onClick={() => setSelectedSeason(sn)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer shrink-0 ${
                      selectedSeason === sn
                        ? 'bg-amber-300 text-[#101538]'
                        : 'bg-white/10 text-white/80 hover:bg-white/20'
                    }`}
                  >
                    Temporada {sn}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {loadingSeries ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-white/80">
                  <CircleNotch size={28} weight="bold" className="animate-spin text-amber-300" />
                  <span className="text-xs font-semibold">Carregando episódios...</span>
                </div>
              ) : currentEpisodes.length === 0 ? (
                <p className="py-10 text-center text-xs text-white/70">Nenhum episódio disponível nesta temporada.</p>
              ) : (
                currentEpisodes.map((ep) => (
                  <button
                    key={ep.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => onPlayEpisode(openSeries, ep)}
                    className="w-full flex items-center gap-3.5 p-3 rounded-[16px] bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-left transition cursor-pointer"
                  >
                    <div className="w-24 aspect-video rounded-xl bg-[#0e1333] overflow-hidden shrink-0 relative flex items-center justify-center">
                      {ep.thumbnail || openSeries.poster ? (
                        <img
                          src={ep.thumbnail || openSeries.poster}
                          alt={ep.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Play size={18} weight="fill" className="text-amber-300" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-amber-300">Episódio {ep.episodeNum}</p>
                      <p className="text-sm font-bold text-white truncate mt-0.5">{ep.title}</p>
                      {ep.duration && <p className="text-[10px] text-white/60 mt-0.5">{ep.duration}</p>}
                    </div>
                    <span
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#101538] shrink-0"
                      style={{ background: 'linear-gradient(135deg, #FFE14D 0%, #25DCC3 100%)' }}
                    >
                      <Play size={15} weight="fill" className="ml-0.5" />
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* PARENTAL PIN KEYPAD MODAL */}
      {pinModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPinModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[24px] bg-[#151b45] border-2 border-white/15 p-6 shadow-2xl text-center"
          >
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3 text-[#101538]"
              style={{ background: 'linear-gradient(135deg, #FFE14D 0%, #FF8A4C 100%)' }}
            >
              <LockKey size={26} weight="fill" />
            </div>
            <h3 className="font-display text-lg font-extrabold text-white">
              {pinModal === 'setup_and_lock' ? 'Criar PIN dos Pais (4 dígitos)' : 'Digite o PIN para sair'}
            </h3>
            <p className="text-xs text-white/70 mt-1">
              {pinModal === 'setup_and_lock'
                ? 'Este código será exigido sempre que alguém tentar sair do VISTUNO KIDS.'
                : 'Acesso protegido pelo Controle Parental.'}
            </p>

            <div className="flex items-center justify-center gap-3 my-5">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-extrabold transition ${
                    pinInput.length > idx
                      ? 'border-amber-300 bg-amber-300/20 text-white'
                      : 'border-white/15 bg-black/30 text-white/30'
                  }`}
                >
                  {pinInput.length > idx ? '●' : ''}
                </div>
              ))}
            </div>

            {pinError && <p className="text-xs text-rose-300 font-semibold mb-3">{pinError}</p>}

            <div className="grid grid-cols-3 gap-2.5 max-w-[240px] mx-auto">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => appendDigit(d)}
                  className="h-12 rounded-xl bg-white/12 hover:bg-white/20 active:scale-95 text-base font-extrabold text-white transition cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPinModal(null)}
                className="h-12 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-white/70 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => appendDigit('0')}
                className="h-12 rounded-xl bg-white/12 hover:bg-white/20 active:scale-95 text-base font-extrabold text-white transition cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPinInput((p) => p.slice(0, -1))}
                className="h-12 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-white/80 cursor-pointer"
              >
                Apagar
              </button>
            </div>

            <button
              type="button"
              onClick={handlePinConfirm}
              className="mt-5 w-full py-3 rounded-full text-sm font-black uppercase text-[#101538] shadow-xl cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #FFE14D 0%, #25DCC3 100%)' }}
            >
              {pinModal === 'setup_and_lock' ? 'Salvar PIN e Travar Kids' : 'Confirmar PIN'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
