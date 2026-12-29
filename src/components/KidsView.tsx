import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenText,
  CircleNotch,
  FilmSlate,
  LockKey,
  LockKeyOpen,
  MagnifyingGlass,
  MonitorPlay,
  Palette,
  Play,
  ShieldCheck,
  SignOut,
  Smiley,
  Sparkle,
  Star,
  Television,
  X,
} from '@phosphor-icons/react';
import type {
  GroupedVod,
  LiveChannel,
  SeriesEpisode,
  SeriesItem,
  VodItem,
  WatchHistoryEntry,
} from '../types/media';
import { filterKidsCatalog } from '../utils/kidsFilter';
import { groupLiveChannels, groupVodItems, smartMatch } from '../utils/dedupe';
import {
  KIDS_BACKDROPS,
  KIDS_CUSTOM_ASSETS,
  loadKidsBackdropId,
  resolveKidsAssetUrl,
  saveKidsBackdropId,
  type KidsBackdropId,
} from '../config/kidsThemeAssets';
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

type KidsTab = 'all' | 'movies' | 'series' | 'biblical' | 'live';

interface KidsHeroSlide {
  id: string;
  kind: 'movie' | 'series';
  title: string;
  categoryName: string;
  year?: string;
  rating?: string;
  plot?: string;
  poster?: string;
  backdrop?: string;
  isBiblical: boolean;
  movieGroup?: GroupedVod;
  seriesItem?: SeriesItem;
}

const KIDS_HERO_INTERVAL_MS = 15000;

function getKidsDayKey(): number {
  const now = new Date();
  return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
}

function kidsDailyHash(seed: string, dayKey: number): number {
  let h = dayKey ^ 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 0x85ebca6b);
    h = (h ^ (h >>> 13)) >>> 0;
  }
  return (h % 1000) / 1000;
}

/** Renders a custom alpha PNG icon from `public/kids/...`, gracefully falling back to Phosphor icon */
const KidsIconSlot: React.FC<{
  assetPath: string;
  alt: string;
  fallback: React.ReactNode;
  sizeClass?: string;
}> = ({ assetPath, alt, fallback, sizeClass = 'w-5 h-5' }) => {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return (
    <img
      src={resolveKidsAssetUrl(assetPath)}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${sizeClass} object-contain shrink-0 pointer-events-none select-none`}
    />
  );
};

/** Renders an optional floating alpha-transparent mascot PNG; silently hides until provided */
const KidsAlphaMascot: React.FC<{
  assetPath: string;
  alt: string;
  className?: string;
}> = ({ assetPath, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      src={resolveKidsAssetUrl(assetPath)}
      alt={alt}
      onError={() => setFailed(true)}
      loading="lazy"
      className={`pointer-events-none select-none object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.45)] ${className}`}
    />
  );
};

/**
 * VISTUNO KIDS — Standalone Safe Streaming Environment
 *
 * Mirrors VISTUNO main Home's luminous Hero + 120fps TV D-Pad architecture,
 * tailored for kids with:
 * - Fixed top playful navigation bar (`Início`, `Desenhos`, `Séries`, `Bíblicos`, `TV Kids`)
 * - 4 selectable illustrated worlds (`public/kids/bg-*.png`) + alpha-transparent character slots
 * - Dedicated `Desenhos Bíblicos` rail & tab
 * - Mandatory 4-digit PIN gate whenever a Parental PIN exists (cannot return to main VISTUNO without PIN)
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

  // Illustrated background world selector (pre-wired to `public/kids/bg-*.png`)
  const [backdropId, setBackdropId] = useState<KidsBackdropId>(() => loadKidsBackdropId());
  const [bgImgFailedMap, setBgImgFailedMap] = useState<Record<string, boolean>>({});
  const [biblicalBannerFailed, setBiblicalBannerFailed] = useState(false);

  // Built-in safe Kids Series episode modal (child NEVER leaves VISTUNO KIDS)
  const [openSeries, setOpenSeries] = useState<SeriesItem | null>(null);
  const [seriesSeasons, setSeriesSeasons] = useState<Record<number, SeriesEpisode[]>>({});
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [loadingSeries, setLoadingSeries] = useState(false);

  // Exact scroll & card restoration when returning from Series detail modal
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const savedScrollTopRef = useRef<number>(0);
  const savedCardKeyRef = useRef<string | null>(null);

  // Parental PIN modal state
  const [pinModal, setPinModal] = useState<'setup_and_lock' | 'unlock_exit' | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  // CRITICAL: Whenever a PIN has been created (`parentalPin` is non-empty),
  // returning to standard VISTUNO ALWAYS requires entering that PIN!
  const requiresPinToExit = Boolean(parentalPin);
  const isStrictlyLocked = kidsLocked || isKidsProfile || requiresPinToExit;

  const activeBackdrop = useMemo(
    () => KIDS_BACKDROPS.find((b) => b.id === backdropId) || KIDS_BACKDROPS[0],
    [backdropId]
  );

  const cycleBackdrop = () => {
    const idx = KIDS_BACKDROPS.findIndex((b) => b.id === backdropId);
    const next = KIDS_BACKDROPS[(idx + 1) % KIDS_BACKDROPS.length];
    setBackdropId(next.id);
    saveKidsBackdropId(next.id);
  };

  // Maximum-strictness safe filter + dedicated Biblical Cartoons subset
  const {
    kidsChannels,
    kidsMovies,
    kidsSeries,
    biblicalChannels,
    biblicalMovies,
    biblicalSeries,
  } = useMemo(() => filterKidsCatalog(channels, movies, series), [channels, movies, series]);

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

  // Dedicated Biblical subsets (also respects active search query)
  const groupedBiblicalMovies = useMemo(() => {
    const grouped = groupVodItems(biblicalMovies, groupDuplicates);
    if (!query.trim()) return grouped;
    return grouped.filter((m) => smartMatch(`${m.cleanTitle} ${m.categoryName}`, query));
  }, [biblicalMovies, groupDuplicates, query]);

  const filteredBiblicalSeries = useMemo(() => {
    if (!query.trim()) return biblicalSeries;
    return biblicalSeries.filter((s) => smartMatch(`${s.name} ${s.categoryName}`, query));
  }, [biblicalSeries, query]);

  const groupedBiblicalChannels = useMemo(() => {
    const grouped = groupLiveChannels(biblicalChannels, groupDuplicates);
    if (!query.trim()) return grouped;
    return grouped.filter((c) => smartMatch(`${c.cleanName} ${c.categoryName}`, query));
  }, [biblicalChannels, groupDuplicates, query]);

  const totalBiblicalCount =
    groupedBiblicalMovies.length + filteredBiblicalSeries.length + groupedBiblicalChannels.length;

  const dayKey = useMemo(() => getKidsDayKey(), []);

  // Curated Full-Bleed Kids Hero Slides (Movies + Series, 24h native rotation, up to 10 slides)
  const heroSlides = useMemo<KidsHeroSlide[]>(() => {
    const biblicalMovieIds = new Set(biblicalMovies.map((m) => m.id));
    const biblicalSeriesIds = new Set(biblicalSeries.map((s) => s.id));

    const movieCandidates: (KidsHeroSlide & { score: number })[] = groupedKidsMovies
      .filter((m) => Boolean(m.backdrop || m.poster))
      .map((m) => {
        const ratingNum = parseFloat(m.rating || '0') || 0;
        const yr = parseInt(m.year || '0', 10) || 0;
        const score =
          (m.backdrop ? 46 : 30) +
          (yr >= 2024 ? 18 : yr >= 2020 ? 10 : 0) +
          Math.min(25, ratingNum * 2.6) +
          kidsDailyHash(`km-${m.groupKey}`, dayKey) * 24;
        return {
          id: `km-${m.groupKey}`,
          kind: 'movie' as const,
          title: m.cleanTitle,
          categoryName: m.categoryName || 'Animação Kids',
          year: m.year,
          rating: m.rating,
          plot: m.plot,
          poster: m.poster,
          backdrop: m.backdrop,
          isBiblical: m.variants.some((v) => biblicalMovieIds.has(v.item.id)),
          movieGroup: m,
          score,
        };
      });

    const seriesCandidates: (KidsHeroSlide & { score: number })[] = filteredKidsSeries
      .filter((s) => Boolean(s.backdrop || s.poster))
      .map((s) => {
        const ratingNum = parseFloat(s.rating || '0') || 0;
        const score =
          (s.backdrop ? 44 : 28) +
          Math.min(25, ratingNum * 2.6) +
          kidsDailyHash(`ks-${s.id}`, dayKey) * 24;
        return {
          id: `ks-${s.id}`,
          kind: 'series' as const,
          title: s.name,
          categoryName: s.categoryName || 'Série Kids',
          year: s.year,
          rating: s.rating,
          plot: s.plot,
          poster: s.poster,
          backdrop: s.backdrop,
          isBiblical: biblicalSeriesIds.has(s.id),
          seriesItem: s,
          score,
        };
      });

    const merged = [...movieCandidates, ...seriesCandidates].sort((a, b) => b.score - a.score);
    return merged.slice(0, 10);
  }, [groupedKidsMovies, filteredKidsSeries, biblicalMovies, biblicalSeries, dayKey]);

  // Daily-rotated Top Kids rail
  const topKidsMovies = useMemo(() => {
    return [...groupedKidsMovies]
      .sort((a, b) => {
        const scoreA =
          (parseFloat(a.rating || '0') || 5) * 4 + kidsDailyHash(`top-${a.groupKey}`, dayKey) * 14;
        const scoreB =
          (parseFloat(b.rating || '0') || 5) * 4 + kidsDailyHash(`top-${b.groupKey}`, dayKey) * 14;
        return scoreB - scoreA;
      })
      .slice(0, 16);
  }, [groupedKidsMovies, dayKey]);

  // Auto-advance Hero every 15s (pauses while modal/search/subtab open)
  useEffect(() => {
    if (
      heroSlides.length <= 1 ||
      tab !== 'all' ||
      query.trim() ||
      openSeries ||
      pinModal ||
      showSafetyNotice
    ) {
      return;
    }
    const t = window.setInterval(() => {
      setHeroIdx((i) => (i + 1) % heroSlides.length);
    }, KIDS_HERO_INTERVAL_MS);
    return () => window.clearInterval(t);
  }, [heroSlides.length, tab, query, openSeries, pinModal, showSafetyNotice]);

  const activeHero = heroSlides[heroIdx % Math.max(1, heroSlides.length)] || null;

  const closeSeriesAndRestoreFocus = useCallback(() => {
    setOpenSeries(null);
    const savedScroll = savedScrollTopRef.current;
    const savedKey = savedCardKeyRef.current;
    window.requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = savedScroll;
      }
      if (savedKey) {
        const el = document.querySelector<HTMLElement>(
          `[data-kids-card-key="${CSS.escape(savedKey)}"]`
        );
        if (el) el.focus({ preventScroll: true });
      }
    });
  }, []);

  const handleExitRequest = useCallback(() => {
    if (requiresPinToExit) {
      setPinInput('');
      setPinError(null);
      setPinModal('unlock_exit');
    } else if (isKidsProfile && onSwitchProfile) {
      onSwitchProfile();
    } else {
      onExitKids();
    }
  }, [requiresPinToExit, isKidsProfile, onSwitchProfile, onExitKids]);

  // TV Back button behavior inside Kids:
  // 1) Closes PIN modal -> 2) Closes Series modal (restoring exact scroll/focus)
  // -> 3) Returns subtab to Kids Home -> 4) Prompts for PIN if created, else exits Kids!
  useEffect(() => {
    const onTvBack = (ev: Event) => {
      if (pinModal) {
        ev.preventDefault();
        setPinModal(null);
        return;
      }
      if (openSeries) {
        ev.preventDefault();
        closeSeriesAndRestoreFocus();
        return;
      }
      if (query.trim()) {
        ev.preventDefault();
        setQuery('');
        return;
      }
      if (tab !== 'all') {
        ev.preventDefault();
        setTab('all');
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
      // On Kids Home: NEVER bypass PIN if created!
      ev.preventDefault();
      handleExitRequest();
    };
    window.addEventListener('vistuno:tv-back', onTvBack);
    return () => window.removeEventListener('vistuno:tv-back', onTvBack);
  }, [pinModal, openSeries, query, tab, closeSeriesAndRestoreFocus, handleExitRequest]);

  // Keyboard digit support inside PIN modal (Desktop + Bluetooth TV keyboards)
  const appendDigit = useCallback((digit: string) => {
    setPinError(null);
    setPinInput((prev) => (prev.length < 4 ? prev + digit : prev));
  }, []);

  const handlePinConfirm = useCallback(() => {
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
  }, [pinInput, pinModal, parentalPin, onSaveParentalPin, onSetKidsLocked, isKidsProfile, onSwitchProfile, onExitKids]);

  useEffect(() => {
    if (!pinModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setPinInput((p) => p.slice(0, -1));
      } else if (e.key === 'Enter' && pinInput.length === 4) {
        e.preventDefault();
        handlePinConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pinModal, pinInput.length, appendDigit, handlePinConfirm]);

  const handleOpenKidsSeries = async (s: SeriesItem, cardKey?: string) => {
    savedScrollTopRef.current = scrollContainerRef.current?.scrollTop ?? 0;
    savedCardKeyRef.current = cardKey || `series-${s.id}`;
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

  const handleOpenSetupPin = () => {
    setPinInput('');
    setPinError(null);
    if (parentalPin) {
      // Already has PIN -> ensure Kids stays locked or let parent test/exit
      onSetKidsLocked(true);
    } else {
      setPinModal('setup_and_lock');
    }
  };

  const totalKidsItems =
    groupedKidsMovies.length + filteredKidsSeries.length + groupedKidsChannels.length;

  const tabOptions: {
    id: KidsTab;
    label: string;
    assetPath: string;
    fallbackIcon: React.ReactNode;
    accent?: 'gold' | 'teal';
  }[] = [
    {
      id: 'all',
      label: 'Início',
      assetPath: KIDS_CUSTOM_ASSETS.icons.all,
      fallbackIcon: <Sparkle size={16} weight="duotone" />,
    },
    {
      id: 'movies',
      label: 'Desenhos',
      assetPath: KIDS_CUSTOM_ASSETS.icons.movies,
      fallbackIcon: <FilmSlate size={16} weight="duotone" />,
    },
    {
      id: 'series',
      label: 'Séries',
      assetPath: KIDS_CUSTOM_ASSETS.icons.series,
      fallbackIcon: <MonitorPlay size={16} weight="duotone" />,
    },
    {
      id: 'biblical',
      label: 'Bíblicos',
      assetPath: KIDS_CUSTOM_ASSETS.icons.biblical,
      fallbackIcon: <BookOpenText size={16} weight="duotone" />,
      accent: 'gold',
    },
    {
      id: 'live',
      label: 'TV Kids',
      assetPath: KIDS_CUSTOM_ASSETS.icons.live,
      fallbackIcon: <Television size={16} weight="duotone" />,
    },
  ];

  const seasonNumbers = Object.keys(seriesSeasons)
    .map(Number)
    .sort((a, b) => a - b);
  const currentEpisodes = seriesSeasons[selectedSeason] || [];

  const renderMovieCard = (
    g: GroupedVod,
    railMode: boolean,
    keyPrefix = 'km',
    isBiblicalBadge = false
  ) => {
    const cardKey = `${keyPrefix}-${g.groupKey}`;
    return (
      <button
        key={cardKey}
        type="button"
        data-focusable="true"
        data-kids-card-key={cardKey}
        onClick={() => onPlayMovie(g.variants[0].item, g.variants[0].label)}
        className={`kids-card group text-left cursor-pointer flex flex-col rounded-[16px] ${
          railMode ? 'shrink-0 w-[140px] sm:w-[164px] lg:w-[178px]' : 'w-full'
        }`}
      >
        <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[16px] bg-[#16204e] border border-white/[0.08]">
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

          {isBiblicalBadge && (
            <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] bg-amber-400/90 text-[#1b1404] text-[9px] font-extrabold uppercase tracking-wider shadow">
              Bíblico
            </span>
          )}

          {g.rating && parseFloat(g.rating) > 0 && (
            <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-[7px] bg-black/75 text-amber-300 text-[10px] font-bold font-mono-meta">
              <Star size={10} weight="fill" />
              {parseFloat(g.rating).toFixed(1)}
            </span>
          )}
        </div>

        <div className="pt-2 px-0.5">
          <p className="text-xs sm:text-[13px] font-semibold text-white line-clamp-2 leading-snug group-hover:text-[#25DCC3] transition-colors">
            {g.cleanTitle}
          </p>
          <p className="text-[11px] text-white/55 mt-0.5 truncate">
            {g.year || (isBiblicalBadge ? 'História Bíblica' : 'Infantil')}
          </p>
        </div>
      </button>
    );
  };

  const renderSeriesCard = (
    s: SeriesItem,
    railMode: boolean,
    keyPrefix = 'ks',
    isBiblicalBadge = false
  ) => {
    const cardKey = `${keyPrefix}-${s.id}`;
    return (
      <button
        key={cardKey}
        type="button"
        data-focusable="true"
        data-kids-card-key={cardKey}
        onClick={() => handleOpenKidsSeries(s, cardKey)}
        className={`kids-card group text-left cursor-pointer flex flex-col rounded-[16px] ${
          railMode ? 'shrink-0 w-[140px] sm:w-[164px] lg:w-[178px]' : 'w-full'
        }`}
      >
        <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[16px] bg-[#16204e] border border-white/[0.08]">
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

          {isBiblicalBadge && (
            <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] bg-amber-400/90 text-[#1b1404] text-[9px] font-extrabold uppercase tracking-wider shadow">
              Bíblico
            </span>
          )}
        </div>

        <div className="pt-2 px-0.5">
          <p className="text-xs sm:text-[13px] font-semibold text-white line-clamp-2 leading-snug group-hover:text-[#25DCC3] transition-colors">
            {s.name}
          </p>
          <p className="text-[11px] text-white/55 mt-0.5 truncate">
            {s.year || (isBiblicalBadge ? 'Série Bíblica' : 'Série Kids')}
          </p>
        </div>
      </button>
    );
  };

  const renderLiveCard = (g: (typeof groupedKidsChannels)[number], railMode: boolean) => (
    <button
      key={g.groupKey}
      type="button"
      data-focusable="true"
      onClick={() => onPlayChannel(g.variants[0].channel)}
      className={`kids-card group flex items-center gap-3.5 p-3 rounded-[16px] bg-[#15204d]/90 hover:bg-[#1c2b66] border border-white/[0.1] text-left transition cursor-pointer ${
        railMode ? 'shrink-0 w-[248px] sm:w-[272px]' : 'w-full'
      }`}
    >
      <div className="w-14 h-11 rounded-[11px] bg-[#0c1332] border border-white/[0.08] flex items-center justify-center overflow-hidden shrink-0">
        {g.logo ? (
          <img src={g.logo} alt={g.cleanName} className="w-full h-full object-contain p-1.5" />
        ) : (
          <Television size={20} weight="duotone" className="text-[#25DCC3]" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white truncate">{g.cleanName}</p>
        <p className="text-[11px] text-white/60 truncate mt-0.5 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#25DCC3] shrink-0" />
          {g.variants.length > 1 ? `${g.variants.length} sinais` : 'Ao vivo'}
        </p>
      </div>
      <span className="w-8 h-8 rounded-full bg-[#25DCC3]/15 text-[#25DCC3] group-hover:bg-[#25DCC3] group-hover:text-[#0c1330] flex items-center justify-center shrink-0 transition-colors">
        <Play size={14} weight="fill" className="ml-0.5" />
      </span>
    </button>
  );

  const bgImageUrl = resolveKidsAssetUrl(activeBackdrop.imagePath);
  const bgImageBroken = Boolean(bgImgFailedMap[activeBackdrop.id]);

  return (
    <div
      className="flex-1 flex flex-col min-h-0 kids-universe-bg overflow-hidden text-white relative"
      style={{ backgroundImage: activeBackdrop.fallbackGradient }}
    >
      {/* ILLUSTRATED KIDS BACKGROUND LAYER (Pre-wired for Nano Banana `public/kids/bg-*.jpg`) */}
      {!bgImageBroken && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
          <img
            key={activeBackdrop.id}
            src={bgImageUrl}
            alt=""
            onError={() =>
              setBgImgFailedMap((prev) => ({ ...prev, [activeBackdrop.id]: true }))
            }
            className="w-full h-full object-cover object-center opacity-65 transition-opacity duration-700"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(10,16,42,0.40) 0%, rgba(11,17,44,0.58) 46%, rgba(9,14,36,0.84) 100%)',
            }}
          />
        </div>
      )}

      {/* FIXED TOP KIDS NAVIGATION BAR — Simple, joyful, 120fps D-Pad ready */}
      <div
        data-tv-zone="nav"
        className="shrink-0 px-3 sm:px-6 pt-3 pb-2 pt-safe z-30 relative"
      >
        <header className="rounded-[22px] bg-[#121c46]/88 backdrop-blur-xl border border-white/[0.11] shadow-[0_14px_34px_rgba(0,0,0,0.42)] px-4 sm:px-5 py-2.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3">
            {/* Kids Logo + PIN Status */}
            <div className="flex items-center gap-3 min-w-0">
              <VistunoKidsLogo size="md" />
              {requiresPinToExit && (
                <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#25DCC3]/14 border border-[#25DCC3]/25 text-[#25DCC3] text-[11px] font-semibold shrink-0">
                  <ShieldCheck size={13} weight="fill" />
                  PIN Ativo
                </span>
              )}
            </div>

            {/* Center Simple Playful Tabs (Desktop / TV) */}
            <nav className="hidden lg:flex items-center gap-1.5">
              {tabOptions.map((item) => {
                const active = tab === item.id;
                const isGold = item.accent === 'gold';
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => {
                      setTab(item.id);
                      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                    }}
                    className={`kids-nav-btn relative inline-flex items-center gap-2 px-4 py-2 rounded-[14px] text-[13px] font-semibold cursor-pointer ${
                      active
                        ? isGold
                          ? 'bg-amber-400/20 text-amber-200'
                          : 'bg-[#1f2e6d] text-white'
                        : 'text-white/70 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <span
                      className={
                        active
                          ? isGold
                            ? 'text-amber-300'
                            : 'text-[#25DCC3]'
                          : isGold
                            ? 'text-amber-300/80'
                            : ''
                      }
                    >
                      <KidsIconSlot
                        assetPath={item.assetPath}
                        alt={item.label}
                        fallback={item.fallbackIcon}
                        sizeClass="w-6 h-6"
                      />
                    </span>
                    <span>{item.label}</span>
                    {active && (
                      <span
                        className={`absolute bottom-0.5 left-4 right-4 h-[2.5px] rounded-full ${
                          isGold ? 'bg-amber-300' : 'bg-[#25DCC3]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right Controls: Search + World Switcher + PIN + Exit */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative hidden md:block w-40 xl:w-48">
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
                  className="w-full pl-9 pr-7 py-2 rounded-[12px] bg-[#0c1434]/90 border border-white/[0.1] text-xs text-white placeholder-white/45 focus:border-[#25DCC3]"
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

              {/* Cycle Illustrated Kids World */}
              <button
                type="button"
                data-focusable="true"
                onClick={cycleBackdrop}
                title={`Cenário: ${activeBackdrop.label} (clique para trocar)`}
                className="kids-nav-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[#1a2559] hover:bg-[#233275] border border-white/[0.1] text-xs font-semibold text-white/90 cursor-pointer"
              >
                <Palette size={15} weight="duotone" style={{ color: activeBackdrop.accentHex }} />
                <span className="hidden xl:inline">{activeBackdrop.label}</span>
              </button>

              {/* Setup PIN (only shown if user hasn't created a PIN yet) */}
              {!requiresPinToExit && (
                <button
                  type="button"
                  data-focusable="true"
                  onClick={handleOpenSetupPin}
                  title="Criar PIN de 4 dígitos para proteger a saída do Kids"
                  className="kids-nav-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[#1a2559] hover:bg-[#233275] border border-white/[0.1] text-xs font-semibold text-white/90 cursor-pointer"
                >
                  <KidsIconSlot
                    assetPath={KIDS_CUSTOM_ASSETS.icons.pin}
                    alt="PIN"
                    fallback={<LockKey size={15} weight="duotone" className="text-[#25DCC3]" />}
                    sizeClass="w-5 h-5"
                  />
                  <span className="hidden sm:inline">Criar PIN</span>
                </button>
              )}

              {/* Exit Kids (Always requires PIN when a PIN exists!) */}
              <button
                type="button"
                data-focusable="true"
                onClick={handleExitRequest}
                className="kids-nav-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#25DCC3] hover:brightness-105 text-[#0a132e] text-xs font-extrabold cursor-pointer shadow-[0_6px_18px_rgba(37,220,195,0.28)]"
              >
                {requiresPinToExit ? (
                  <LockKeyOpen size={15} weight="bold" />
                ) : (
                  <SignOut size={15} weight="bold" />
                )}
                <span>{requiresPinToExit ? 'Sair com PIN' : 'Sair do Kids'}</span>
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Secondary Row */}
          <div className="flex lg:hidden flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1.5 border-t border-white/[0.08]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {tabOptions.map((item) => {
                const active = tab === item.id;
                const isGold = item.accent === 'gold';
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => {
                      setTab(item.id);
                      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                    }}
                    className={`kids-nav-btn shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[11px] text-xs font-semibold cursor-pointer ${
                      active
                        ? isGold
                          ? 'bg-amber-300 text-[#1b1404] font-bold'
                          : 'bg-[#25DCC3] text-[#0b122e] font-bold'
                        : 'bg-[#0e1535]/90 text-white/75 hover:text-white'
                    }`}
                  >
                    <KidsIconSlot
                      assetPath={item.assetPath}
                      alt={item.label}
                      fallback={item.fallbackIcon}
                      sizeClass="w-4 h-4"
                    />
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
                className="w-full pl-9 pr-7 py-2 rounded-[11px] bg-[#0c1434] border border-white/[0.1] text-xs text-white placeholder-white/45 focus:border-[#25DCC3]"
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

      {/* KIDS CATALOG BODY — 120fps D-Pad Zone */}
      <div
        ref={scrollContainerRef}
        data-tv-zone="content"
        className="flex-1 overflow-y-auto relative z-10 pb-16"
      >
        {totalKidsItems === 0 && tab !== 'biblical' ? (
          <div className="px-4 sm:px-8 pt-6">
            <div className="relative py-14 text-center max-w-lg mx-auto space-y-4 rounded-[24px] bg-[#131e4a]/88 backdrop-blur-md border border-white/[0.1] p-8 overflow-hidden">
              <KidsAlphaMascot
                assetPath={KIDS_CUSTOM_ASSETS.characters.bunny}
                alt="Mascote Kids"
                className="w-28 h-28 mx-auto kids-mascot-float"
              />
              <div className="w-16 h-16 rounded-2xl bg-[#25DCC3]/15 text-[#25DCC3] flex items-center justify-center mx-auto">
                <Smiley size={36} weight="duotone" />
              </div>
              <h3 className="font-display text-xl font-bold text-white">
                Nenhum conteúdo infantil validado nesta lista
              </h3>
              <p className="text-xs sm:text-sm text-white/65 leading-relaxed">
                Para evitar qualquer vazamento de filmes adultos, terror ou romances, o{' '}
                <strong className="text-white">VISTUNO KIDS</strong> libera apenas conteúdos de categorias
                explicitamente infantis ou desenhos bíblicos seguros.
              </p>
              {query && (
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setQuery('')}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-[12px] bg-[#1e2c68] hover:bg-[#273880] text-xs font-semibold text-white cursor-pointer"
                >
                  Limpar busca "{query}"
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* FULL-BLEED VISTUNO-STYLE KIDS HERO (Shown on Kids Home `Início`) */}
            {!query.trim() && tab === 'all' && activeHero && (
              <section className="relative w-full min-h-[340px] sm:min-h-[400px] lg:min-h-[450px] flex items-end overflow-hidden mb-6">
                {/* Feathered Luminous Full-Bleed Artwork — Zero Hard Borders */}
                {(activeHero.backdrop || activeHero.poster) && (
                  <div className="absolute inset-0 overflow-hidden pointer-events-none">
                    <img
                      key={`kh-bg-${activeHero.id}`}
                      src={activeHero.backdrop || activeHero.poster}
                      alt=""
                      aria-hidden="true"
                      className="w-full h-full object-cover object-[center_24%] brightness-[1.06] contrast-[1.03] scale-[1.02] transition-opacity duration-500"
                    />
                    {/* Soft cinematic vignette fading seamlessly into the illustrated Kids backdrop */}
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(92deg, rgba(11,17,44,0.92) 0%, rgba(11,17,44,0.62) 44%, rgba(11,17,44,0.16) 76%, rgba(11,17,44,0.08) 100%)',
                      }}
                    />
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(11,17,44,0.28) 0%, rgba(11,17,44,0) 32%, rgba(11,17,44,0.72) 82%, rgba(11,17,44,0.98) 100%)',
                      }}
                    />
                  </div>
                )}

                {/* Floating Alpha Character peeking playfully in the Hero corner */}
                <KidsAlphaMascot
                  assetPath={KIDS_CUSTOM_ASSETS.characters.fox}
                  alt="Mascote Raposa Kids"
                  className="hidden md:block absolute right-8 lg:right-14 bottom-10 w-36 lg:w-48 h-auto z-10 kids-mascot-float"
                />

                {/* Hero Foreground Content */}
                <div
                  key={activeHero.id}
                  className="relative z-20 w-full px-5 sm:px-9 lg:px-12 pb-8 pt-14 flex flex-col gap-4 max-w-3xl"
                >
                  <div className="flex items-center gap-2.5 flex-wrap text-xs font-semibold text-white/80 font-mono-meta">
                    <span
                      className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-[0.12em] ${
                        activeHero.isBiblical
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-300/30'
                          : 'bg-[#25DCC3]/18 text-[#25DCC3] border border-[#25DCC3]/30'
                      }`}
                    >
                      {activeHero.isBiblical
                        ? 'Destaque Bíblico'
                        : activeHero.kind === 'series'
                          ? 'Série Kids'
                          : 'Destaque Kids'}
                    </span>
                    {activeHero.year && <span>{activeHero.year}</span>}
                    <span className="text-white/60">{activeHero.categoryName}</span>
                    {activeHero.rating && parseFloat(activeHero.rating) > 0 && (
                      <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                        <Star size={12} weight="fill" />
                        {parseFloat(activeHero.rating).toFixed(1)}
                      </span>
                    )}
                  </div>

                  <h1
                    className="font-display font-extrabold text-white leading-[1.03] tracking-[-0.03em] drop-shadow-[0_4px_20px_rgba(0,0,0,0.55)]"
                    style={{ fontSize: 'clamp(1.85rem, 4.2vw, 3.35rem)' }}
                  >
                    {activeHero.title}
                  </h1>

                  {activeHero.plot && (
                    <p className="text-xs sm:text-sm text-white/80 line-clamp-2 max-w-xl leading-relaxed drop-shadow">
                      {activeHero.plot}
                    </p>
                  )}

                  {/* Actions + Direct D-Pad Navigable Hero Progress Bars */}
                  <div className="pt-1 flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={() => {
                          if (activeHero.kind === 'movie' && activeHero.movieGroup) {
                            onPlayMovie(
                              activeHero.movieGroup.variants[0].item,
                              activeHero.movieGroup.variants[0].label
                            );
                          } else if (activeHero.kind === 'series' && activeHero.seriesItem) {
                            handleOpenKidsSeries(activeHero.seriesItem, activeHero.id);
                          }
                        }}
                        className="vistuno-btn-primary inline-flex items-center gap-2.5 px-7 py-3.5 rounded-[14px] bg-[#25DCC3] hover:brightness-105 text-[#09122c] font-display text-sm font-extrabold shadow-[0_12px_28px_rgba(37,220,195,0.32)] cursor-pointer"
                      >
                        <Play size={17} weight="fill" />
                        <span>{activeHero.kind === 'series' ? 'Ver Episódios' : 'Assistir Agora'}</span>
                      </button>
                    </div>

                    {heroSlides.length > 1 && (
                      <div
                        className="flex items-center gap-1.5"
                        role="tablist"
                        aria-label="Destaques Kids"
                      >
                        {heroSlides.map((slide, idx) => {
                          const isCurrent = idx === heroIdx % heroSlides.length;
                          return (
                            <button
                              key={slide.id}
                              type="button"
                              data-focusable="true"
                              role="tab"
                              aria-selected={isCurrent}
                              aria-label={`Destaque Kids ${idx + 1}: ${slide.title}`}
                              onClick={() => setHeroIdx(idx)}
                              onFocus={() => setHeroIdx(idx)}
                              className={`tv-hero-dot relative h-2 rounded-full transition-all duration-200 cursor-pointer ${
                                isCurrent
                                  ? 'w-10 bg-[#25DCC3]'
                                  : 'w-2.5 bg-white/30 hover:bg-white/60'
                              }`}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* KIDS HOME RAILS (`Início`) */}
            {tab === 'all' && !query.trim() ? (
              <div className="px-4 sm:px-8 space-y-9">
                {/* 100% Isolated Kids-Only Continue Watching */}
                {kidsHistory.length > 0 && (
                  <div className="relative">
                    <ScrollRail
                      title="Continuar assistindo"
                      badge={
                        <KidsAlphaMascot
                          assetPath={KIDS_CUSTOM_ASSETS.characters.bunny}
                          alt=""
                          className="w-10 h-10 sm:w-11 sm:h-11 ml-1"
                        />
                      }
                    >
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
                            className="kids-card group shrink-0 w-[224px] sm:w-[252px] text-left cursor-pointer rounded-[16px]"
                          >
                            <div className="relative aspect-video w-full rounded-[16px] bg-[#16204e] overflow-hidden border border-white/[0.08]">
                              {entry.poster ? (
                                <img
                                  src={entry.poster}
                                  alt={entry.title}
                                  className="w-full h-full object-cover"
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
                                <div className="absolute inset-x-0 bottom-0 h-1 bg-black/55">
                                  <div className="h-full bg-[#25DCC3]" style={{ width: `${pct}%` }} />
                                </div>
                              )}
                            </div>
                            <p className="text-xs sm:text-[13px] font-semibold text-white truncate mt-2">
                              {entry.title}
                            </p>
                            <p className="text-[11px] text-white/55 truncate">{entry.subtitle}</p>
                          </button>
                        );
                      })}
                    </ScrollRail>
                  </div>
                )}

                {/* Top Desenhos & Animações */}
                {topKidsMovies.length > 0 && (
                  <ScrollRail
                    title="Top Desenhos & Filmes"
                    badge={
                      <KidsAlphaMascot
                        assetPath={KIDS_CUSTOM_ASSETS.characters.dragon}
                        alt=""
                        className="w-10 h-10 sm:w-11 sm:h-11 ml-1"
                      />
                    }
                    actionLabel={groupedKidsMovies.length > 10 ? 'Ver todos' : undefined}
                    onAction={groupedKidsMovies.length > 10 ? () => setTab('movies') : undefined}
                  >
                    {topKidsMovies.map((g) => renderMovieCard(g, true, 'top-km'))}
                  </ScrollRail>
                )}

                {/* DEDICATED DESENHOS BÍBLICOS RAIL */}
                {totalBiblicalCount > 0 ? (
                  <div className="rounded-[24px] p-4 sm:p-5 bg-gradient-to-br from-amber-500/[0.12] via-[#15204c]/80 to-[#11193f]/85 border border-amber-300/20 relative overflow-hidden">
                    <KidsAlphaMascot
                      assetPath={KIDS_CUSTOM_ASSETS.characters.doveLamb}
                      alt="Desenhos Bíblicos"
                      className="hidden sm:block absolute right-6 top-3 w-20 h-20 opacity-90 kids-mascot-float"
                    />
                    <ScrollRail
                      title="Desenhos Bíblicos"
                      badge={
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                          <BookOpenText size={12} weight="fill" />
                          Histórias de Fé
                        </span>
                      }
                      actionLabel="Ver seção Bíblica"
                      onAction={() => {
                        setTab('biblical');
                        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                      }}
                    >
                      {groupedBiblicalMovies
                        .slice(0, 14)
                        .map((g) => renderMovieCard(g, true, 'bib-km', true))}
                      {filteredBiblicalSeries
                        .slice(0, 10)
                        .map((s) => renderSeriesCard(s, true, 'bib-ks', true))}
                    </ScrollRail>
                  </div>
                ) : (
                  /* Subtle compact shortcut card to Biblical section when playlist doesn't have biblical items yet */
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => {
                      setTab('biblical');
                      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                    }}
                    className="kids-card w-full text-left rounded-[20px] p-5 bg-gradient-to-r from-amber-400/[0.13] via-[#162152]/85 to-[#121a42]/90 border border-amber-300/20 flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                        <KidsIconSlot
                          assetPath={KIDS_CUSTOM_ASSETS.icons.biblical}
                          alt="Bíblicos"
                          fallback={<BookOpenText size={24} weight="duotone" />}
                          sizeClass="w-8 h-8"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-base font-bold text-amber-200">
                          Espaço Desenhos Bíblicos
                        </p>
                        <p className="text-xs text-white/65 truncate">
                          Histórias bíblicas animadas e educativas filtradas automaticamente da sua lista
                        </p>
                      </div>
                    </div>
                    <KidsAlphaMascot
                      assetPath={KIDS_CUSTOM_ASSETS.characters.doveLamb}
                      alt=""
                      className="hidden sm:block w-14 h-14 shrink-0"
                    />
                  </button>
                )}

                {/* Séries Kids */}
                {filteredKidsSeries.length > 0 && (
                  <ScrollRail
                    title="Séries Infantis"
                    badge={
                      <KidsAlphaMascot
                        assetPath={KIDS_CUSTOM_ASSETS.characters.owl}
                        alt=""
                        className="w-10 h-10 sm:w-11 sm:h-11 ml-1"
                      />
                    }
                    actionLabel={filteredKidsSeries.length > 10 ? 'Ver todas' : undefined}
                    onAction={filteredKidsSeries.length > 10 ? () => setTab('series') : undefined}
                  >
                    {filteredKidsSeries.slice(0, 24).map((s) => renderSeriesCard(s, true, 'home-ks'))}
                  </ScrollRail>
                )}

                {/* Canais Infantis ao Vivo */}
                {groupedKidsChannels.length > 0 && (
                  <ScrollRail
                    title="Canais Infantis ao Vivo"
                    badge={
                      <KidsAlphaMascot
                        assetPath={KIDS_CUSTOM_ASSETS.characters.astroBear}
                        alt=""
                        className="w-10 h-10 sm:w-11 sm:h-11 ml-1"
                      />
                    }
                    actionLabel={groupedKidsChannels.length > 6 ? 'Ver todos' : undefined}
                    onAction={groupedKidsChannels.length > 6 ? () => setTab('live') : undefined}
                  >
                    {groupedKidsChannels.slice(0, 18).map((g) => renderLiveCard(g, true))}
                  </ScrollRail>
                )}
              </div>
            ) : tab === 'biblical' ? (
              /* DEDICATED DESENHOS BÍBLICOS TAB */
              <div className="px-4 sm:px-8 pt-2 space-y-8">
                <section className="relative rounded-[24px] overflow-hidden bg-gradient-to-br from-amber-500/20 via-[#1a2252]/90 to-[#111942]/95 border border-amber-300/25 p-6 sm:p-8 min-h-[180px] flex items-center justify-between gap-6">
                  {!biblicalBannerFailed && (
                    <>
                      <img
                        src={resolveKidsAssetUrl(KIDS_CUSTOM_ASSETS.bannerBiblicos)}
                        alt=""
                        aria-hidden="true"
                        onError={() => setBiblicalBannerFailed(true)}
                        className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(92deg, rgba(16,22,56,0.92) 0%, rgba(16,22,56,0.65) 55%, rgba(16,22,56,0.22) 100%)',
                        }}
                      />
                    </>
                  )}

                  <div className="relative z-10 max-w-2xl space-y-2.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-[11px] font-bold uppercase tracking-wider">
                      <BookOpenText size={14} weight="fill" />
                      Sessão Especial VISTUNO KIDS
                    </span>
                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                      Desenhos Bíblicos
                    </h2>
                    <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                      Histórias inspiradoras da Bíblia, aventuras de fé e animações cristãs seguras —
                      como Superbook, Midinho, Smilinguido, 3 Palavrinhas, A Arca de Noé e muito mais.
                    </p>
                  </div>

                  <KidsAlphaMascot
                    assetPath={KIDS_CUSTOM_ASSETS.characters.doveLamb}
                    alt="Ovelhinha e Pombinha"
                    className="relative z-10 hidden sm:block w-28 h-28 lg:w-36 lg:h-36 shrink-0 kids-mascot-float"
                  />
                </section>

                {totalBiblicalCount === 0 ? (
                  <div className="rounded-[22px] bg-[#141f4d]/85 border border-white/[0.1] p-10 text-center max-w-xl mx-auto space-y-3">
                    <BookOpenText size={38} weight="duotone" className="text-amber-300 mx-auto" />
                    <h3 className="font-display text-lg font-bold text-white">
                      Nenhum desenho bíblico encontrado nesta lista ainda
                    </h3>
                    <p className="text-xs sm:text-sm text-white/65 leading-relaxed">
                      Assim que sua lista IPTV tiver desenhos bíblicos (como <em>Superbook</em>,{' '}
                      <em>Midinho</em>, <em>Smilinguido</em>, <em>3 Palavrinhas</em>,{' '}
                      <em>Os Vegetais</em>, <em>A Arca de Noé</em> ou uma categoria infantil bíblica),
                      eles aparecerão automaticamente aqui!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-9">
                    {groupedBiblicalMovies.length > 0 && (
                      <section>
                        <h3 className="font-display text-base sm:text-lg font-bold text-amber-200 mb-4 flex items-center gap-2">
                          <FilmSlate size={18} weight="duotone" className="text-amber-300" />
                          <span>Filmes &amp; Animações Bíblicas</span>
                          <span className="text-xs font-medium text-white/50 tabular-nums">
                            ({groupedBiblicalMovies.length})
                          </span>
                        </h3>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
                          {groupedBiblicalMovies
                            .slice(0, 96)
                            .map((g) => renderMovieCard(g, false, 'bibtab-km', true))}
                        </div>
                      </section>
                    )}

                    {filteredBiblicalSeries.length > 0 && (
                      <section>
                        <h3 className="font-display text-base sm:text-lg font-bold text-amber-200 mb-4 flex items-center gap-2">
                          <MonitorPlay size={18} weight="duotone" className="text-amber-300" />
                          <span>Séries Bíblicas Infantis</span>
                          <span className="text-xs font-medium text-white/50 tabular-nums">
                            ({filteredBiblicalSeries.length})
                          </span>
                        </h3>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
                          {filteredBiblicalSeries
                            .slice(0, 96)
                            .map((s) => renderSeriesCard(s, false, 'bibtab-ks', true))}
                        </div>
                      </section>
                    )}

                    {groupedBiblicalChannels.length > 0 && (
                      <section>
                        <h3 className="font-display text-base sm:text-lg font-bold text-amber-200 mb-4 flex items-center gap-2">
                          <Television size={18} weight="duotone" className="text-amber-300" />
                          <span>Canais Bíblicos Infantis</span>
                          <span className="text-xs font-medium text-white/50 tabular-nums">
                            ({groupedBiblicalChannels.length})
                          </span>
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                          {groupedBiblicalChannels.slice(0, 36).map((g) => renderLiveCard(g, false))}
                        </div>
                      </section>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* SPECIFIC CATEGORY TAB OR ACTIVE SEARCH = CLEAN POSTER-FIRST GRID */
              <div className="px-4 sm:px-8 pt-2 space-y-9">
                {(tab === 'all' || tab === 'live') && groupedKidsChannels.length > 0 && (
                  <section>
                    <h2 className="font-display text-base sm:text-lg font-bold text-white mb-4 flex items-center gap-2">
                      <Television size={18} weight="duotone" className="text-[#25DCC3]" />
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
                      <FilmSlate size={18} weight="duotone" className="text-[#25DCC3]" />
                      <span>Desenhos &amp; Filmes</span>
                      <span className="text-xs font-medium text-white/50 tabular-nums">
                        ({groupedKidsMovies.length})
                      </span>
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
                      {groupedKidsMovies.slice(0, 96).map((g) => renderMovieCard(g, false, 'grid-km'))}
                    </div>
                  </section>
                )}

                {(tab === 'all' || tab === 'series') && filteredKidsSeries.length > 0 && (
                  <section>
                    <h2 className="font-display text-base sm:text-lg font-bold text-white mb-4 flex items-center gap-2">
                      <MonitorPlay size={18} weight="duotone" className="text-[#25DCC3]" />
                      <span>Séries Kids</span>
                      <span className="text-xs font-medium text-white/50 tabular-nums">
                        ({filteredKidsSeries.length})
                      </span>
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
                      {filteredKidsSeries.slice(0, 96).map((s) => renderSeriesCard(s, false, 'grid-ks'))}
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
          onClick={closeSeriesAndRestoreFocus}
        >
          <div
            data-tv-scope="modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="vistuno-modal-in w-full sm:max-w-2xl max-h-[86vh] rounded-t-[22px] sm:rounded-[22px] bg-[#131e4c] border border-white/15 shadow-2xl overflow-hidden flex flex-col pb-safe sm:pb-0"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {openSeries.poster && (
                  <img
                    src={openSeries.poster}
                    alt={openSeries.name}
                    className="w-11 h-14 rounded-[10px] object-cover shrink-0 border border-white/12"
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
                data-focusable="true"
                onClick={closeSeriesAndRestoreFocus}
                className="kids-nav-btn w-9 h-9 rounded-[11px] bg-[#1c2860] hover:bg-[#26367d] text-white flex items-center justify-center cursor-pointer shrink-0"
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
                    data-focusable="true"
                    onClick={() => setSelectedSeason(sn)}
                    className={`kids-nav-btn px-3.5 py-1.5 rounded-[10px] text-xs font-semibold cursor-pointer shrink-0 ${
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
                <p className="py-10 text-center text-xs text-white/60">
                  Nenhum episódio disponível nesta temporada.
                </p>
              ) : (
                currentEpisodes.map((ep) => (
                  <button
                    key={ep.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => onPlayEpisode(openSeries, ep)}
                    className="kids-card w-full flex items-center gap-3.5 p-3 rounded-[14px] bg-[#0e1639] hover:bg-[#1a265c] border border-white/[0.08] text-left transition cursor-pointer"
                  >
                    <div className="w-24 aspect-video rounded-[9px] bg-[#16204e] overflow-hidden shrink-0 relative flex items-center justify-center">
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
                      {ep.duration && (
                        <p className="text-[10px] text-white/55 mt-0.5">{ep.duration}</p>
                      )}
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

      {/* MANDATORY PARENTAL PIN KEYPAD MODAL (120fps D-Pad + Keyboard ready) */}
      {pinModal && (
        <div
          className="fixed inset-0 z-50 bg-black/82 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPinModal(null)}
        >
          <div
            data-tv-scope="modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="vistuno-modal-in w-full max-w-sm rounded-[24px] bg-[#131e4c] border border-white/15 p-6 shadow-2xl text-center"
          >
            <div className="flex items-center justify-center mb-3">
              <KidsIconSlot
                assetPath={KIDS_CUSTOM_ASSETS.icons.pin}
                alt="PIN"
                fallback={
                  <div className="w-12 h-12 rounded-2xl bg-[#25DCC3]/15 text-[#25DCC3] flex items-center justify-center">
                    <LockKey size={26} weight="fill" />
                  </div>
                }
                sizeClass="w-14 h-14 drop-shadow-[0_10px_20px_rgba(0,0,0,0.45)]"
              />
            </div>
            <h3 className="font-display text-lg font-bold text-white">
              {pinModal === 'setup_and_lock'
                ? 'Criar PIN dos Pais (4 dígitos)'
                : 'Digite o PIN para voltar ao VISTUNO'}
            </h3>
            <p className="text-xs text-white/65 mt-1">
              {pinModal === 'setup_and_lock'
                ? 'Com o PIN criado, só será possível sair do VISTUNO KIDS digitando este código.'
                : 'Ambiente protegido pelo PIN dos Pais.'}
            </p>

            <div className="flex items-center justify-center gap-3 my-5">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-11 h-12 rounded-[12px] border-2 flex items-center justify-center text-xl font-bold transition ${
                    pinInput.length > idx
                      ? 'border-[#25DCC3] bg-[#25DCC3]/15 text-white'
                      : 'border-white/15 bg-[#0d1538] text-white/30'
                  }`}
                >
                  {pinInput.length > idx ? '●' : ''}
                </div>
              ))}
            </div>

            {pinError && <p className="text-xs text-rose-300 font-semibold mb-3">{pinError}</p>}

            <div className="grid grid-cols-3 gap-2.5 max-w-[248px] mx-auto">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  data-focusable="true"
                  onClick={() => appendDigit(d)}
                  className="kids-pin-key h-12 rounded-[12px] bg-[#1b275c] text-base font-bold text-white cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                data-focusable="true"
                onClick={() => setPinModal(null)}
                className="kids-pin-key h-12 rounded-[12px] bg-[#0e163a] text-xs font-semibold text-white/75 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                data-focusable="true"
                onClick={() => appendDigit('0')}
                className="kids-pin-key h-12 rounded-[12px] bg-[#1b275c] text-base font-bold text-white cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                data-focusable="true"
                onClick={() => setPinInput((p) => p.slice(0, -1))}
                className="kids-pin-key h-12 rounded-[12px] bg-[#0e163a] text-xs font-semibold text-white/80 cursor-pointer"
              >
                Apagar
              </button>
            </div>

            <button
              type="button"
              data-focusable="true"
              onClick={handlePinConfirm}
              className="kids-nav-btn mt-5 w-full py-3 rounded-[14px] bg-[#25DCC3] hover:brightness-105 text-[#0b122e] text-sm font-extrabold shadow-lg cursor-pointer"
            >
              {pinModal === 'setup_and_lock' ? 'Salvar PIN e Proteger Kids' : 'Confirmar PIN'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
