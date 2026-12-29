import React, { useEffect, useMemo, useState } from 'react';
import {
  CircleNotch,
  FilmSlate,
  LockKey,
  LockKeyOpen,
  MagnifyingGlass,
  MonitorPlay,
  Play,
  ShieldCheck,
  SignOut,
  Smiley,
  Sparkle,
  Star,
  Television,
  X,
} from '@phosphor-icons/react';
import type { LiveChannel, SeriesEpisode, SeriesItem, VodItem, WatchHistoryEntry } from '../types/media';
import { filterKidsCatalog } from '../utils/kidsFilter';
import { groupLiveChannels, groupVodItems, smartMatch } from '../utils/dedupe';
import { VistunoKidsLogo } from './VistunoKidsLogo';
import { ScrollRail } from './ScrollRail';
import { KidsSafetyNoticeModal } from './KidsSafetyNoticeModal';
import { hasAcceptedKidsNotice } from '../services/storage';

interface KidsViewProps {
  channels: LiveChannel[];
  movies: VodItem[];
  series: SeriesItem[];
  kidsHistory: WatchHistoryEntry[];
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
  onPlayHistoryEntry: (entry: WatchHistoryEntry) => void;
}

type KidsTab = 'all' | 'movies' | 'series' | 'live';

/**
 * VISTUNO KIDS — Standalone Safe Streaming Environment
 * Clean, cohesive single-system streaming UI (matches the flagship restraint of VISTUNO main,
 * tinted in deep midnight navy #0E1535 with clean solid #25DCC3 accent — zero AI neon blobs or rainbow clutter).
 */
export const KidsView: React.FC<KidsViewProps> = ({
  channels,
  movies,
  series,
  kidsHistory,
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
  onPlayHistoryEntry,
}) => {
  const [tab, setTab] = useState<KidsTab>('all');
  const [query, setQuery] = useState('');
  const [heroIdx, setHeroIdx] = useState(0);
  const [showSafetyNotice, setShowSafetyNotice] = useState<boolean>(() => !hasAcceptedKidsNotice());

  // Built-in safe Kids Series episode modal (child NEVER leaves VISTUNO KIDS)
  const [openSeries, setOpenSeries] = useState<SeriesItem | null>(null);
  const [seriesSeasons, setSeriesSeasons] = useState<Record<number, SeriesEpisode[]>>({});
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [loadingSeries, setLoadingSeries] = useState(false);

  // Parental PIN modal state
  const [pinModal, setPinModal] = useState<'setup_and_lock' | 'unlock_exit' | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const isStrictlyLocked = kidsLocked || isKidsProfile;

  // Maximum-strictness safe filter (dedicated Kids folders + strict blocklist)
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
    if (spotlightMovies.length <= 1 || openSeries || pinModal || showSafetyNotice) return;
    const t = window.setInterval(() => {
      setHeroIdx((i) => (i + 1) % spotlightMovies.length);
    }, 12000);
    return () => window.clearInterval(t);
  }, [spotlightMovies.length, openSeries, pinModal, showSafetyNotice]);

  useEffect(() => {
    const onTvBack = (ev: Event) => {
      if (pinModal) {
        ev.preventDefault();
        setPinModal(null);
      } else if (openSeries) {
        ev.preventDefault();
        setOpenSeries(null);
      }
    };
    window.addEventListener('vistuno:tv-back', onTvBack);
    return () => window.removeEventListener('vistuno:tv-back', onTvBack);
  }, [pinModal, openSeries]);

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
    icon: React.ReactNode;
  }[] = [
    { id: 'all', label: 'Início', icon: <Sparkle size={16} weight="regular" /> },
    { id: 'movies', label: 'Desenhos', icon: <FilmSlate size={16} weight="regular" /> },
    { id: 'series', label: 'Séries', icon: <MonitorPlay size={16} weight="regular" /> },
    { id: 'live', label: 'TV Kids', icon: <Television size={16} weight="regular" /> },
  ];

  const seasonNumbers = Object.keys(seriesSeasons)
    .map(Number)
    .sort((a, b) => a - b);
  const currentEpisodes = seriesSeasons[selectedSeason] || [];

  const renderMovieCard = (g: (typeof groupedKidsMovies)[number], railMode: boolean) => (
    <button
      key={g.groupKey}
      type="button"
      data-focusable="true"
      onClick={() => onPlayMovie(g.variants[0].item, g.variants[0].label)}
      className={`kids-card group text-left cursor-pointer flex flex-col rounded-[14px] ${
        railMode ? 'shrink-0 w-[138px] sm:w-[162px] lg:w-[176px]' : 'w-full'
      }`}
    >
      <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[14px] bg-[#161f4c]">
        {g.poster ? (
          <img
            src={g.poster}
            alt={g.cleanTitle}
            loading="lazy"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-white/25">
            <FilmSlate size={34} weight="duotone" />
          </div>
        )}

        {g.rating && parseFloat(g.rating) > 0 && (
          <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-[6px] bg-black/75 backdrop-blur-sm text-amber-300 text-[10px] font-bold font-mono-meta">
            <Star size={10} weight="fill" />
            {parseFloat(g.rating).toFixed(1)}
          </span>
        )}
      </div>

      <div className="pt-2 px-0.5">
        <p className="text-xs sm:text-[13px] font-semibold text-white line-clamp-2 leading-snug group-hover:text-[#25DCC3] transition-colors">
          {g.cleanTitle}
        </p>
        <p className="text-[11px] text-white/50 mt-0.5 truncate">{g.year || 'Infantil'}</p>
      </div>
    </button>
  );

  const renderSeriesCard = (s: SeriesItem, railMode: boolean) => (
    <button
      key={s.id}
      type="button"
      data-focusable="true"
      onClick={() => handleOpenKidsSeries(s)}
      className={`kids-card group text-left cursor-pointer flex flex-col rounded-[14px] ${
        railMode ? 'shrink-0 w-[138px] sm:w-[162px] lg:w-[176px]' : 'w-full'
      }`}
    >
      <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[14px] bg-[#161f4c]">
        {s.poster ? (
          <img
            src={s.poster}
            alt={s.name}
            loading="lazy"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-white/25">
            <MonitorPlay size={34} weight="duotone" />
          </div>
        )}
      </div>

      <div className="pt-2 px-0.5">
        <p className="text-xs sm:text-[13px] font-semibold text-white line-clamp-2 leading-snug group-hover:text-[#25DCC3] transition-colors">
          {s.name}
        </p>
        <p className="text-[11px] text-white/50 mt-0.5 truncate">{s.year || 'Série Kids'}</p>
      </div>
    </button>
  );

  const renderLiveCard = (g: (typeof groupedKidsChannels)[number], railMode: boolean) => (
    <button
      key={g.groupKey}
      type="button"
      data-focusable="true"
      onClick={() => onPlayChannel(g.variants[0].channel)}
      className={`kids-card group flex items-center gap-3.5 p-3 rounded-[14px] bg-[#161f4c] hover:bg-[#1d285e] border border-white/[0.08] text-left transition cursor-pointer ${
        railMode ? 'shrink-0 w-[248px] sm:w-[270px]' : 'w-full'
      }`}
    >
      <div className="w-14 h-11 rounded-[10px] bg-[#0c1230] border border-white/[0.06] flex items-center justify-center overflow-hidden shrink-0">
        {g.logo ? (
          <img src={g.logo} alt={g.cleanName} className="w-full h-full object-contain p-1.5" />
        ) : (
          <Television size={20} weight="duotone" className="text-[#25DCC3]" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white truncate">{g.cleanName}</p>
        <p className="text-[11px] text-white/55 truncate mt-0.5 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#25DCC3] shrink-0" />
          {g.variants.length > 1 ? `${g.variants.length} sinais` : 'Ao vivo'}
        </p>
      </div>
      <span className="w-8 h-8 rounded-full bg-[#25DCC3]/15 text-[#25DCC3] group-hover:bg-[#25DCC3] group-hover:text-[#0c1330] flex items-center justify-center shrink-0 transition-colors">
        <Play size={14} weight="fill" className="ml-0.5" />
      </span>
    </button>
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 kids-universe-bg overflow-hidden text-white relative">
      {/* FLOATING ROUNDED VISTUNO KIDS BAR — Same clean floating dock architecture as VISTUNO main */}
      <div className="shrink-0 px-3 sm:px-6 pt-3 pb-2 pt-safe z-20">
        <header className="vistuno-dock-surface rounded-[20px] bg-[#141c44]/92 backdrop-blur-2xl border border-white/[0.09] px-4 sm:px-5 py-2.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3">
            {/* Official 3D VISTUNO KIDS Logo */}
            <div className="flex items-center gap-3 min-w-0">
              <VistunoKidsLogo size="md" />
              {isStrictlyLocked && (
                <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#25DCC3]/12 text-[#25DCC3] text-[11px] font-semibold shrink-0">
                  <ShieldCheck size={13} weight="fill" />
                  Travado com PIN
                </span>
              )}
            </div>

            {/* Clean Single-System Center Navigation (lg+) */}
            <nav className="hidden lg:flex items-center gap-1">
              {tabOptions.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => setTab(item.id)}
                    className={`relative inline-flex items-center gap-2 px-4 py-2 rounded-[12px] text-[13px] font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#1f2b63] text-white'
                        : 'text-white/65 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className={active ? 'text-[#25DCC3]' : ''}>{item.icon}</span>
                    <span>{item.label}</span>
                    {active && (
                      <span className="absolute bottom-0 left-3.5 right-3.5 h-[2px] rounded-full bg-[#25DCC3]" />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative hidden md:block w-44 xl:w-52">
                <MagnifyingGlass
                  size={15}
                  weight="regular"
                  className="text-white/50 absolute left-3 top-2.5 pointer-events-none"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar no Kids..."
                  className="w-full pl-9 pr-7 py-2 rounded-[10px] bg-[#0e1535] border border-white/[0.09] text-xs text-white placeholder-white/45 focus:border-[#25DCC3]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2.5 top-2 text-white/60 hover:text-white cursor-pointer"
                  >
                    <X size={14} weight="bold" />
                  </button>
                )}
              </div>

              {!isStrictlyLocked && (
                <button
                  type="button"
                  data-focusable="true"
                  onClick={handleLockClick}
                  title="Travar VISTUNO KIDS com PIN"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#1b2454] hover:bg-[#232f6b] border border-white/[0.09] text-xs font-semibold text-white/90 transition cursor-pointer"
                >
                  <LockKey size={15} weight="regular" className="text-[#25DCC3]" />
                  <span className="hidden sm:inline">PIN</span>
                </button>
              )}

              <button
                type="button"
                data-focusable="true"
                onClick={handleExitRequest}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#25DCC3] hover:brightness-105 text-[#0b122e] text-xs font-bold transition cursor-pointer"
              >
                {isStrictlyLocked ? <LockKeyOpen size={15} weight="bold" /> : <SignOut size={15} weight="bold" />}
                <span>{isStrictlyLocked ? 'Área dos Pais' : 'Sair do Kids'}</span>
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Secondary Row */}
          <div className="flex lg:hidden flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1.5 border-t border-white/[0.07]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {tabOptions.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => setTab(item.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#25DCC3] text-[#0b122e] font-bold'
                        : 'bg-[#0e1535] text-white/75 hover:text-white'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative md:hidden w-full sm:w-52">
              <MagnifyingGlass
                size={15}
                weight="regular"
                className="text-white/50 absolute left-3 top-2.5 pointer-events-none"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar no Kids..."
                className="w-full pl-9 pr-7 py-2 rounded-[10px] bg-[#0e1535] border border-white/[0.09] text-xs text-white placeholder-white/45 focus:border-[#25DCC3]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-2 text-white/60 hover:text-white cursor-pointer"
                >
                  <X size={14} weight="bold" />
                </button>
              )}
            </div>
          </div>
        </header>
      </div>

      {/* KIDS CATALOG BODY */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-7 py-3 space-y-9 pb-14">
        {totalKidsItems === 0 ? (
          <div className="py-16 text-center max-w-lg mx-auto space-y-4 rounded-[20px] bg-[#141c44] border border-white/[0.08] p-8 mt-4">
            <div className="w-16 h-16 rounded-2xl bg-[#25DCC3]/15 text-[#25DCC3] flex items-center justify-center mx-auto">
              <Smiley size={36} weight="duotone" />
            </div>
            <h3 className="font-display text-xl font-bold text-white">
              Nenhum conteúdo infantil validado nesta lista
            </h3>
            <p className="text-xs sm:text-sm text-white/65 leading-relaxed">
              Para evitar qualquer vazamento de filmes adultos, terror ou romances, o{' '}
              <strong className="text-white">VISTUNO KIDS</strong> libera apenas conteúdos de categorias explicitamente
              infantis. O catálogo pode variar conforme a organização de cada lista.
            </p>
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-[10px] bg-[#1e295e] hover:bg-[#273578] text-xs font-semibold text-white cursor-pointer"
              >
                Limpar busca "{query}"
              </button>
            )}
          </div>
        ) : (
          <>
            {/* CLEAN CINEMATIC KIDS HERO (Same restraint & readability as VISTUNO main Home) */}
            {!query.trim() && (tab === 'all' || tab === 'movies') && activeSpotlight && (
              <section className="relative rounded-[20px] overflow-hidden bg-[#141c44] border border-white/[0.08] shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
                {(activeSpotlight.backdrop || activeSpotlight.poster) && (
                  <img
                    key={`bg-${activeSpotlight.groupKey}`}
                    src={activeSpotlight.backdrop || activeSpotlight.poster}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover object-center scale-110 blur-2xl opacity-35"
                  />
                )}
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(95deg, #0e1535 0%, rgba(14,21,53,0.88) 54%, rgba(14,21,53,0.42) 100%)',
                  }}
                />

                <div key={activeSpotlight.groupKey} className="relative z-10 p-6 sm:p-8 lg:p-10 flex flex-col sm:flex-row items-center justify-between gap-6">
                  <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
                    <div className="vistuno-hero-item vistuno-hero-item-1 flex items-center justify-center sm:justify-start gap-2.5 text-xs font-semibold text-white/70 font-mono-meta">
                      <span className="px-2.5 py-0.5 rounded-[6px] bg-[#25DCC3]/15 text-[#25DCC3] text-[10px] font-bold uppercase tracking-[0.12em]">
                        Destaque Kids
                      </span>
                      {activeSpotlight.year && <span>{activeSpotlight.year}</span>}
                      {activeSpotlight.rating && parseFloat(activeSpotlight.rating) > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                          <Star size={12} weight="fill" />
                          {parseFloat(activeSpotlight.rating).toFixed(1)}
                        </span>
                      )}
                    </div>

                    <h2
                      className="vistuno-hero-item vistuno-hero-item-2 font-display font-bold text-white leading-[1.04] tracking-[-0.03em]"
                      style={{ fontSize: 'clamp(1.65rem, 3.8vw, 3.1rem)' }}
                    >
                      {activeSpotlight.cleanTitle}
                    </h2>

                    <p className="vistuno-hero-item vistuno-hero-item-3 text-xs sm:text-sm text-white/60 font-medium">{activeSpotlight.categoryName}</p>

                    <div className="vistuno-hero-item vistuno-hero-item-4 pt-2 flex items-center justify-center sm:justify-start gap-4 flex-wrap">
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={() =>
                          onPlayMovie(activeSpotlight.variants[0].item, activeSpotlight.variants[0].label)
                        }
                        className="vistuno-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-[12px] bg-[#25DCC3] hover:brightness-105 text-[#0b122e] font-display text-sm font-bold shadow-lg cursor-pointer"
                      >
                        <Play size={16} weight="fill" />
                        Assistir
                      </button>

                      {spotlightMovies.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          {spotlightMovies.map((m, idx) => (
                            <button
                              key={m.groupKey}
                              type="button"
                              onClick={() => setHeroIdx(idx)}
                              aria-label={`Destaque ${idx + 1}`}
                              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                idx === heroIdx % spotlightMovies.length
                                  ? 'w-7 bg-[#25DCC3]'
                                  : 'w-2 bg-white/25 hover:bg-white/50'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Crisp Framed Poster — Zero Stretching */}
                  {(activeSpotlight.poster || activeSpotlight.backdrop) && (
                    <div className="shrink-0 hidden sm:block">
                      <div className="w-[148px] md:w-[172px] lg:w-[188px] aspect-[2/3] rounded-[16px] overflow-hidden border border-white/15 shadow-[0_20px_44px_rgba(0,0,0,0.6)]">
                        <img
                          key={`poster-${activeSpotlight.groupKey}`}
                          src={activeSpotlight.poster || activeSpotlight.backdrop}
                          alt={activeSpotlight.cleanTitle}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* EXPLORAR ("all") = CLEAN HORIZONTAL RAILS (Matching flagship VISTUNO ScrollRail) */}
            {tab === 'all' && !query.trim() ? (
              <div className="space-y-9">
                {/* 100% Isolated Kids-Only Continue Watching */}
                {kidsHistory.length > 0 && (
                  <ScrollRail title="Continuar assistindo">
                    {kidsHistory.slice(0, 12).map((entry) => {
                      const pct =
                        entry.progressSec && entry.durationSec && entry.durationSec > 0
                          ? Math.min(100, Math.round((entry.progressSec / entry.durationSec) * 100))
                          : 0;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          data-focusable="true"
                          onClick={() => onPlayHistoryEntry(entry)}
                          className="kids-card group shrink-0 w-[220px] sm:w-[248px] text-left cursor-pointer rounded-[14px]"
                        >
                          <div className="relative aspect-video w-full rounded-[14px] bg-[#161f4c] overflow-hidden">
                            {entry.poster ? (
                              <img
                                src={entry.poster}
                                alt={entry.title}
                                className="w-full h-full object-cover group-hover:scale-[1.04] transition duration-500"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-white/30">
                                <Play size={24} weight="fill" />
                              </div>
                            )}
                            <span className="absolute bottom-2.5 left-2.5 w-8 h-8 rounded-full bg-[#25DCC3] text-[#0b122e] flex items-center justify-center shadow">
                              <Play size={14} weight="fill" className="ml-0.5" />
                            </span>
                            {pct > 0 && (
                              <div className="absolute inset-x-0 bottom-0 h-1 bg-black/50">
                                <div className="h-full bg-[#25DCC3]" style={{ width: `${pct}%` }} />
                              </div>
                            )}
                          </div>
                          <p className="text-xs sm:text-[13px] font-semibold text-white truncate mt-2">
                            {entry.title}
                          </p>
                          <p className="text-[11px] text-white/50 truncate">{entry.subtitle}</p>
                        </button>
                      );
                    })}
                  </ScrollRail>
                )}

                {groupedKidsChannels.length > 0 && (
                  <ScrollRail
                    title="Canais Infantis ao Vivo"
                    actionLabel={groupedKidsChannels.length > 6 ? 'Ver todos' : undefined}
                    onAction={groupedKidsChannels.length > 6 ? () => setTab('live') : undefined}
                  >
                    {groupedKidsChannels.slice(0, 18).map((g) => renderLiveCard(g, true))}
                  </ScrollRail>
                )}

                {groupedKidsMovies.length > 0 && (
                  <ScrollRail
                    title="Desenhos & Filmes"
                    actionLabel={groupedKidsMovies.length > 10 ? 'Ver todos' : undefined}
                    onAction={groupedKidsMovies.length > 10 ? () => setTab('movies') : undefined}
                  >
                    {groupedKidsMovies.slice(0, 24).map((g) => renderMovieCard(g, true))}
                  </ScrollRail>
                )}

                {filteredKidsSeries.length > 0 && (
                  <ScrollRail
                    title="Séries Kids"
                    actionLabel={filteredKidsSeries.length > 10 ? 'Ver todas' : undefined}
                    onAction={filteredKidsSeries.length > 10 ? () => setTab('series') : undefined}
                  >
                    {filteredKidsSeries.slice(0, 24).map((s) => renderSeriesCard(s, true))}
                  </ScrollRail>
                )}
              </div>
            ) : (
              /* SPECIFIC CATEGORY TAB OR ACTIVE SEARCH = CLEAN POSTER-FIRST GRID */
              <div className="space-y-9">
                {(tab === 'all' || tab === 'live') && groupedKidsChannels.length > 0 && (
                  <section>
                    <h2 className="font-display text-base sm:text-lg font-bold text-white mb-4 flex items-center gap-2">
                      <Television size={18} weight="regular" className="text-[#25DCC3]" />
                      <span>Canais Infantis ao Vivo</span>
                      <span className="text-xs font-medium text-white/50 tabular-nums">
                        ({groupedKidsChannels.length})
                      </span>
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                      {groupedKidsChannels.slice(0, 48).map((g) => renderLiveCard(g, false))}
                    </div>
                  </section>
                )}

                {(tab === 'all' || tab === 'movies') && groupedKidsMovies.length > 0 && (
                  <section>
                    <h2 className="font-display text-base sm:text-lg font-bold text-white mb-4 flex items-center gap-2">
                      <FilmSlate size={18} weight="regular" className="text-[#25DCC3]" />
                      <span>Desenhos &amp; Filmes</span>
                      <span className="text-xs font-medium text-white/50 tabular-nums">
                        ({groupedKidsMovies.length})
                      </span>
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
                      {groupedKidsMovies.slice(0, 96).map((g) => renderMovieCard(g, false))}
                    </div>
                  </section>
                )}

                {(tab === 'all' || tab === 'series') && filteredKidsSeries.length > 0 && (
                  <section>
                    <h2 className="font-display text-base sm:text-lg font-bold text-white mb-4 flex items-center gap-2">
                      <MonitorPlay size={18} weight="regular" className="text-[#25DCC3]" />
                      <span>Séries Kids</span>
                      <span className="text-xs font-medium text-white/50 tabular-nums">
                        ({filteredKidsSeries.length})
                      </span>
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
                      {filteredKidsSeries.slice(0, 96).map((s) => renderSeriesCard(s, false))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* ONE-TIME KIDS SAFETY DISCLAIMER MODAL (Cookie + localStorage) */}
      {showSafetyNotice && (
        <KidsSafetyNoticeModal
          context="enter_kids"
          onConfirm={() => setShowSafetyNotice(false)}
          onCancel={
            !isStrictlyLocked
              ? () => {
                  setShowSafetyNotice(false);
                  onExitKids();
                }
              : undefined
          }
        />
      )}

      {/* SAFE BUILT-IN KIDS SERIES EPISODE MODAL */}
      {openSeries && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setOpenSeries(null)}
        >
          <div
            data-tv-scope="modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="vistuno-modal-in w-full sm:max-w-2xl max-h-[86vh] rounded-t-[20px] sm:rounded-[20px] bg-[#141c44] border border-white/12 shadow-2xl overflow-hidden flex flex-col pb-safe sm:pb-0"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {openSeries.poster && (
                  <img
                    src={openSeries.poster}
                    alt={openSeries.name}
                    className="w-11 h-14 rounded-[10px] object-cover shrink-0 border border-white/10"
                  />
                )}
                <div className="min-w-0">
                  <h3 className="font-display text-base sm:text-lg font-bold text-white truncate">
                    {openSeries.name}
                  </h3>
                  <p className="text-xs text-white/60 truncate">Escolha um episódio para assistir</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenSeries(null)}
                className="w-9 h-9 rounded-[10px] bg-[#1c2658] hover:bg-[#253270] text-white flex items-center justify-center cursor-pointer shrink-0"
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
                    className={`px-3.5 py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer shrink-0 ${
                      selectedSeason === sn
                        ? 'bg-[#25DCC3] text-[#0b122e] font-bold'
                        : 'bg-[#0e1535] text-white/75 hover:text-white'
                    }`}
                  >
                    Temporada {sn}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {loadingSeries ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-white/75">
                  <CircleNotch size={28} weight="bold" className="animate-spin text-[#25DCC3]" />
                  <span className="text-xs font-medium">Carregando episódios...</span>
                </div>
              ) : currentEpisodes.length === 0 ? (
                <p className="py-10 text-center text-xs text-white/60">Nenhum episódio disponível nesta temporada.</p>
              ) : (
                currentEpisodes.map((ep) => (
                  <button
                    key={ep.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => onPlayEpisode(openSeries, ep)}
                    className="kids-card w-full flex items-center gap-3.5 p-3 rounded-[14px] bg-[#0e1535] hover:bg-[#1a2456] border border-white/[0.08] text-left transition cursor-pointer"
                  >
                    <div className="w-24 aspect-video rounded-[8px] bg-[#161f4c] overflow-hidden shrink-0 relative flex items-center justify-center">
                      {ep.thumbnail || openSeries.poster ? (
                        <img
                          src={ep.thumbnail || openSeries.poster}
                          alt={ep.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Play size={18} weight="fill" className="text-[#25DCC3]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#25DCC3]">Episódio {ep.episodeNum}</p>
                      <p className="text-sm font-semibold text-white truncate mt-0.5">{ep.title}</p>
                      {ep.duration && <p className="text-[10px] text-white/55 mt-0.5">{ep.duration}</p>}
                    </div>
                    <span className="w-9 h-9 rounded-full bg-[#25DCC3] text-[#0b122e] flex items-center justify-center shrink-0">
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
            data-tv-scope="modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="vistuno-modal-in w-full max-w-sm rounded-[20px] bg-[#141c44] border border-white/12 p-6 shadow-2xl text-center"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#25DCC3]/15 text-[#25DCC3] flex items-center justify-center mx-auto mb-3">
              <LockKey size={26} weight="fill" />
            </div>
            <h3 className="font-display text-lg font-bold text-white">
              {pinModal === 'setup_and_lock' ? 'Criar PIN dos Pais (4 dígitos)' : 'Digite o PIN para sair'}
            </h3>
            <p className="text-xs text-white/65 mt-1">
              {pinModal === 'setup_and_lock'
                ? 'Este código será exigido sempre que alguém tentar sair do VISTUNO KIDS.'
                : 'Acesso protegido pelo Controle Parental.'}
            </p>

            <div className="flex items-center justify-center gap-3 my-5">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-11 h-12 rounded-[10px] border-2 flex items-center justify-center text-xl font-bold transition ${
                    pinInput.length > idx
                      ? 'border-[#25DCC3] bg-[#25DCC3]/15 text-white'
                      : 'border-white/12 bg-[#0e1535] text-white/30'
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
                  className="h-12 rounded-[10px] bg-[#1b2454] hover:bg-[#24316e] active:scale-95 text-base font-bold text-white transition cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPinModal(null)}
                className="h-12 rounded-[10px] bg-[#0e1535] hover:bg-[#1a2456] text-xs font-semibold text-white/70 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => appendDigit('0')}
                className="h-12 rounded-[10px] bg-[#1b2454] hover:bg-[#24316e] active:scale-95 text-base font-bold text-white transition cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPinInput((p) => p.slice(0, -1))}
                className="h-12 rounded-[10px] bg-[#0e1535] hover:bg-[#1a2456] text-xs font-semibold text-white/75 cursor-pointer"
              >
                Apagar
              </button>
            </div>

            <button
              type="button"
              onClick={handlePinConfirm}
              className="mt-5 w-full py-3 rounded-[12px] bg-[#25DCC3] hover:brightness-105 text-[#0b122e] text-sm font-bold shadow-lg cursor-pointer"
            >
              {pinModal === 'setup_and_lock' ? 'Salvar PIN e Travar Kids' : 'Confirmar PIN'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
