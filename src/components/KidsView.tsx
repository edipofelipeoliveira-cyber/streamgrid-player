import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  BookOpenText,
  Check,
  CircleNotch,
  Eye,
  EyeSlash,
  FilmSlate,
  FolderOpen,
  LockKey,
  LockKeyOpen,
  MagnifyingGlass,
  MonitorPlay,
  Palette,
  Play,
  ShieldStar,
  SignOut,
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
import {
  filterKidsCatalog,
  getKidsCatalogCountsByLevel,
  isHardAdultBlocked,
  isKidsChannel,
  isKidsMovieByLevel,
  isKidsSeriesByLevel,
} from '../utils/kidsFilter';
import { groupLiveChannels, groupVodItems, smartMatch } from '../utils/dedupe';
import {
  buildKidsCategoryKey,
  KIDS_BACKDROPS,
  KIDS_CUSTOM_ASSETS,
  KIDS_FILTER_LEVEL_META,
  loadKidsBackdropId,
  loadKidsCategoryOverrides,
  loadKidsFilterLevel,
  resolveKidsAssetUrl,
  saveKidsBackdropId,
  saveKidsCategoryOverrides,
  saveKidsFilterLevel,
  type KidsBackdropId,
  type KidsCategoryOverrides,
  type KidsCategoryScope,
  type KidsFilterLevel,
} from '../config/kidsThemeAssets';
import { VistunoKidsLogo } from './VistunoKidsLogo';
import { ScrollRail } from './ScrollRail';
import { KidsSafetyNoticeModal } from './KidsSafetyNoticeModal';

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

interface KidsQuickSearchChip {
  id: string;
  label: string;
  keywords: string[];
  switchTab?: KidsTab;
}

const KIDS_QUICK_SEARCH_CHIPS: KidsQuickSearchChip[] = [
  { id: 'biblical', label: 'Bíblicos', keywords: [], switchTab: 'biblical' },
  { id: 'animals', label: 'Animais', keywords: ['animal', 'animais', 'urs', 'cao', 'cachorr', 'gato', 'leao', 'patrulha', 'peppa', 'madagascar', 'pets', 'nemo', 'bicho', 'galinha', 'fazenda'] },
  { id: 'magic', label: 'Magia & Princesas', keywords: ['princesa', 'magia', 'magico', 'fada', 'encanto', 'frozen', 'cinderela', 'barbie', 'bela', 'moana', 'enrolados', 'sereia', 'castelo', 'reino'] },
  { id: 'adventure', label: 'Aventura', keywords: ['aventura', 'dragao', 'ilha', 'tesouro', 'viagem', 'explor', 'sonic', 'mario', 'era do gelo', 'toy story', 'shrek'] },
  { id: 'heroes', label: 'Heróis', keywords: ['heroi', 'incriveis', 'aranha', 'batman', 'lego', 'titas', 'ben 10', 'ladybug', 'miraculous', 'poderoso', 'super'] },
  { id: 'music', label: 'Música & Cantar', keywords: ['music', 'canta', 'sing', 'bita', 'galinha', 'bolofofos', 'palavrinhas', 'palavra cantada', 'trolls', 'show da luna', 'cocomelon'] },
  { id: 'classic', label: 'Clássicos', keywords: ['chaves', 'pica pau', 'tom e jerry', 'scooby', 'looney', 'turma da monica', 'sitio', 'castelo ra', 'smurfs', 'garfield'] },
  { id: 'live', label: 'Canais Ao Vivo', keywords: [], switchTab: 'live' },
];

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
}> = ({ assetPath, alt, fallback, sizeClass = 'w-6 h-6' }) => {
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

/** Optional PNG overlay (ornamental frame/border or grounded mascot) that auto-hides cleanly if not supplied yet */
const KidsOptionalPng: React.FC<{
  assetPath: string;
  alt?: string;
  className?: string;
}> = ({ assetPath, alt = '', className = '' }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [assetPath]);
  if (failed) return null;
  return (
    <img
      src={resolveKidsAssetUrl(assetPath)}
      alt={alt}
      aria-hidden={alt === ''}
      onError={() => setFailed(true)}
      loading="lazy"
      className={`pointer-events-none select-none ${className}`}
    />
  );
};

/**
 * Playful World-Themed Storybook Ornaments
 * Transforms the top bar corners and card atmosphere to genuinely match the active world
 * (Sky Kingdom, Enchanted Forest, Starry Galaxy, Coral Ocean) — also layers custom PNG ornaments when provided!
 */
const KidsHeaderOrnaments: React.FC<{
  worldId: KidsBackdropId;
  accentHex: string;
  secondaryHex: string;
  ornamentPngPath: string;
}> = ({ worldId, accentHex, secondaryHex, ornamentPngPath }) => {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[26px]" aria-hidden="true">
      {/* Optional custom PNG header border overlay (if user generates `ornament-*.png`) */}
      <KidsOptionalPng
        assetPath={ornamentPngPath}
        className="absolute inset-0 w-full h-full object-fill opacity-85"
      />

      {/* Top luminous world ribbon hairline */}
      <div
        className="absolute top-0 left-8 right-8 h-[2px] rounded-full opacity-75"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${accentHex} 28%, ${secondaryHex} 52%, ${accentHex} 76%, transparent 100%)`,
        }}
      />

      {worldId === 'sky' && (
        <>
          <svg className="absolute -top-1 left-3 w-12 h-10 opacity-75 kids-twinkle" viewBox="0 0 64 48" fill="none">
            <path d="M16 10l2.2 5.4L24 17l-5.8 1.6L16 24l-2.2-5.4L8 17l5.8-1.6L16 10z" fill={secondaryHex} />
            <circle cx="38" cy="12" r="2.2" fill={accentHex} opacity="0.85" />
            <path d="M46 20c0-3.3 2.7-6 6-6 2.8 0 5.1 1.9 5.8 4.5a4 4 0 011.2 7.8H44a3.5 3.5 0 012-6.3z" fill="#ffffff" opacity="0.16" />
          </svg>
          <svg className="absolute -bottom-1 right-4 w-14 h-10 opacity-70" viewBox="0 0 72 48" fill="none">
            <path d="M52 10a10 10 0 1011.5 13.8A8 8 0 0152 10z" fill={secondaryHex} opacity="0.85" />
            <circle cx="24" cy="30" r="2" fill={accentHex} />
          </svg>
        </>
      )}

      {worldId === 'forest' && (
        <>
          <svg className="absolute top-0 left-2 w-16 h-12 opacity-80" viewBox="0 0 80 56" fill="none">
            <path d="M6 16C14 8 26 8 32 16C24 22 14 22 6 16Z" fill={accentHex} opacity="0.32" />
            <path d="M22 6C30 4 38 10 38 18C30 18 22 14 22 6Z" fill={accentHex} opacity="0.22" />
            <circle cx="48" cy="16" r="2.6" fill={secondaryHex} className="kids-twinkle" />
            <circle cx="62" cy="10" r="1.8" fill={secondaryHex} opacity="0.7" />
          </svg>
          <svg className="absolute bottom-0 right-3 w-16 h-12 opacity-80" viewBox="0 0 80 56" fill="none">
            <path d="M74 38C66 30 54 30 48 38C56 44 66 44 74 38Z" fill={accentHex} opacity="0.3" />
            <circle cx="34" cy="38" r="2.5" fill={secondaryHex} className="kids-twinkle" />
          </svg>
        </>
      )}

      {worldId === 'space' && (
        <>
          <svg className="absolute top-0 left-3 w-16 h-12 opacity-80" viewBox="0 0 80 56" fill="none">
            <circle cx="24" cy="20" r="7" fill={secondaryHex} opacity="0.38" />
            <ellipse cx="24" cy="20" rx="14" ry="4" transform="rotate(-18 24 20)" stroke={accentHex} strokeWidth="1.6" opacity="0.7" />
            <path d="M54 8l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6 1.6-4z" fill="#FFE066" className="kids-twinkle" />
          </svg>
          <svg className="absolute bottom-0 right-4 w-16 h-12 opacity-75" viewBox="0 0 80 56" fill="none">
            <path d="M58 26l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5z" fill={accentHex} className="kids-twinkle" />
            <circle cx="32" cy="40" r="2" fill={secondaryHex} />
          </svg>
        </>
      )}

      {worldId === 'ocean' && (
        <>
          <svg className="absolute top-0 left-3 w-16 h-12 opacity-80" viewBox="0 0 80 56" fill="none">
            <circle cx="18" cy="18" r="6" stroke={accentHex} strokeWidth="1.5" fill={accentHex} fillOpacity="0.14" />
            <circle cx="32" cy="10" r="3.5" stroke={accentHex} strokeWidth="1.3" fill={accentHex} fillOpacity="0.18" />
            <circle cx="36" cy="24" r="2.2" fill={secondaryHex} opacity="0.8" />
          </svg>
          <svg className="absolute bottom-0 right-4 w-16 h-12 opacity-80" viewBox="0 0 80 56" fill="none">
            <circle cx="56" cy="34" r="6.5" stroke={accentHex} strokeWidth="1.5" fill={accentHex} fillOpacity="0.12" />
            <circle cx="40" cy="40" r="3" stroke={secondaryHex} strokeWidth="1.3" fill={secondaryHex} fillOpacity="0.2" />
          </svg>
        </>
      )}
    </div>
  );
};

/**
 * VISTUNO KIDS — Standalone World-Themed Safe Streaming Environment
 *
 * - 4 Complete Visual Worlds (each dynamically transforms colors, surfaces, borders, buttons, focus rings & ornaments)
 * - 3-Tier Kids Safety Filter (`Rigoroso`, `Moderado`, `Amplo Seguro`) chosen on entry & switchable by parents
 * - Upgraded TV-first Kid-Friendly Search with Visual Quick-Topic Chips
 * - Dedicated `Desenhos Bíblicos` rail & tab + Mandatory PIN lock on exit when a PIN exists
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeChipId, setActiveChipId] = useState<string | null>(null);
  const [heroIdx, setHeroIdx] = useState(0);

  // 3-Level Kids Filter + ALWAYS-SHOWN Player Responsibility Disclaimer on entry (no cookie skip)
  const [filterLevel, setFilterLevel] = useState<KidsFilterLevel>(() => loadKidsFilterLevel());
  const [filterModalMode, setFilterModalMode] = useState<'enter_kids' | 'change_filter' | null>(
    'enter_kids'
  );

  // Parent-managed Kids Folder Overrides (PIN-protected when PIN exists)
  const [categoryOverrides, setCategoryOverrides] = useState<KidsCategoryOverrides>(() =>
    loadKidsCategoryOverrides()
  );
  const [foldersModalOpen, setFoldersModalOpen] = useState(false);
  const [foldersScope, setFoldersScope] = useState<KidsCategoryScope>('movies');
  const [foldersQuery, setFoldersQuery] = useState('');

  // Illustrated World Theme (transforms entire Kids design!)
  const [backdropId, setBackdropId] = useState<KidsBackdropId>(() => loadKidsBackdropId());
  const [bgImgFailedMap, setBgImgFailedMap] = useState<Record<string, boolean>>({});
  const [biblicalBannerFailed, setBiblicalBannerFailed] = useState(false);

  // Built-in safe Kids Series episode modal
  const [openSeries, setOpenSeries] = useState<SeriesItem | null>(null);
  const [seriesSeasons, setSeriesSeasons] = useState<Record<number, SeriesEpisode[]>>({});
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [loadingSeries, setLoadingSeries] = useState(false);

  // Exact scroll & card restoration when returning from Series detail modal
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const savedScrollTopRef = useRef<number>(0);
  const savedCardKeyRef = useRef<string | null>(null);

  // Parental PIN modal state
  const [pinModal, setPinModal] = useState<
    'setup_and_lock' | 'unlock_exit' | 'unlock_filter' | 'unlock_folders' | null
  >(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  // CRITICAL: Whenever a PIN has been created (`parentalPin` is non-empty),
  // returning to standard VISTUNO ALWAYS requires entering that PIN!
  const requiresPinToExit = Boolean(parentalPin);
  const isStrictlyLocked = kidsLocked || isKidsProfile || requiresPinToExit;

  const activeWorld = useMemo(
    () => KIDS_BACKDROPS.find((b) => b.id === backdropId) || KIDS_BACKDROPS[0],
    [backdropId]
  );

  const cycleBackdrop = () => {
    const idx = KIDS_BACKDROPS.findIndex((b) => b.id === backdropId);
    const next = KIDS_BACKDROPS[(idx + 1) % KIDS_BACKDROPS.length];
    setBackdropId(next.id);
    saveKidsBackdropId(next.id);
  };

  const customFoldersCount =
    categoryOverrides.allowedKeys.length + categoryOverrides.blockedKeys.length;

  // Live catalog counts for all 3 levels (computed only when filter modal is open)
  const countsByLevel = useMemo(
    () =>
      filterModalMode
        ? getKidsCatalogCountsByLevel(channels, movies, series, categoryOverrides)
        : undefined,
    [filterModalMode, channels, movies, series, categoryOverrides]
  );

  // 3-Tier safe Kids catalog filter + parent folder overrides + dedicated Biblical subset
  const {
    kidsChannels,
    kidsMovies,
    kidsSeries,
    biblicalChannels,
    biblicalMovies,
    biblicalSeries,
  } = useMemo(
    () => filterKidsCatalog(channels, movies, series, filterLevel, categoryOverrides),
    [channels, movies, series, filterLevel, categoryOverrides]
  );

  // Category directory for the "Gerenciar Pastas do Kids" modal (excludes hard +18/porn folders)
  const folderRows = useMemo(() => {
    if (!foldersModalOpen) return [];
    const allowedSet = new Set(categoryOverrides.allowedKeys);
    const blockedSet = new Set(categoryOverrides.blockedKeys);
    const map = new Map<
      string,
      { key: string; name: string; totalCount: number; autoIncludedCount: number }
    >();

    if (foldersScope === 'movies') {
      for (const m of movies) {
        if (isHardAdultBlocked('', m.categoryName, m.isAdult)) continue;
        const name = m.categoryName || 'Sem Categoria';
        const key = buildKidsCategoryKey('movies', name);
        const cur = map.get(key) || { key, name, totalCount: 0, autoIncludedCount: 0 };
        cur.totalCount += 1;
        if (isKidsMovieByLevel(m, filterLevel)) cur.autoIncludedCount += 1;
        map.set(key, cur);
      }
    } else if (foldersScope === 'series') {
      for (const s of series) {
        if (isHardAdultBlocked('', s.categoryName)) continue;
        const name = s.categoryName || 'Sem Categoria';
        const key = buildKidsCategoryKey('series', name);
        const cur = map.get(key) || { key, name, totalCount: 0, autoIncludedCount: 0 };
        cur.totalCount += 1;
        if (isKidsSeriesByLevel(s, filterLevel)) cur.autoIncludedCount += 1;
        map.set(key, cur);
      }
    } else {
      for (const c of channels) {
        if (isHardAdultBlocked('', c.categoryName, c.isAdult)) continue;
        const name = c.categoryName || 'Sem Categoria';
        const key = buildKidsCategoryKey('live', name);
        const cur = map.get(key) || { key, name, totalCount: 0, autoIncludedCount: 0 };
        cur.totalCount += 1;
        if (isKidsChannel(c)) cur.autoIncludedCount += 1;
        map.set(key, cur);
      }
    }

    const q = foldersQuery.trim();
    return Array.from(map.values())
      .filter((row) => (!q ? true : smartMatch(row.name, q)))
      .map((row) => {
        const isManualAllowed = allowedSet.has(row.key);
        const isManualBlocked = blockedSet.has(row.key);
        const autoVisible = row.autoIncludedCount > 0;
        const effectivelyVisible = isManualBlocked
          ? false
          : isManualAllowed
            ? true
            : autoVisible;
        return {
          ...row,
          isManualAllowed,
          isManualBlocked,
          autoVisible,
          effectivelyVisible,
        };
      })
      .sort((a, b) => {
        // Show currently visible & customized folders first, then alphabetically
        if (a.effectivelyVisible !== b.effectivelyVisible) return a.effectivelyVisible ? -1 : 1;
        if (a.isManualBlocked !== b.isManualBlocked) return a.isManualBlocked ? -1 : 1;
        return a.name.localeCompare(b.name, 'pt-BR');
      });
  }, [foldersModalOpen, foldersScope, foldersQuery, movies, series, channels, filterLevel, categoryOverrides]);

  const toggleFolderVisibility = (
    key: string,
    currentlyVisible: boolean,
    autoVisible: boolean
  ) => {
    setCategoryOverrides((prev) => {
      const allowed = new Set(prev.allowedKeys);
      const blocked = new Set(prev.blockedKeys);
      if (currentlyVisible) {
        // Hide folder
        allowed.delete(key);
        if (autoVisible) blocked.add(key);
        else blocked.delete(key);
      } else {
        // Allow folder
        blocked.delete(key);
        if (!autoVisible) allowed.add(key);
        else allowed.delete(key);
      }
      const next: KidsCategoryOverrides = {
        allowedKeys: Array.from(allowed),
        blockedKeys: Array.from(blocked),
      };
      saveKidsCategoryOverrides(next);
      return next;
    });
  };

  const resetFolderOverrides = () => {
    const empty: KidsCategoryOverrides = { allowedKeys: [], blockedKeys: [] };
    setCategoryOverrides(empty);
    saveKidsCategoryOverrides(empty);
  };

  const activeChip = useMemo(
    () => KIDS_QUICK_SEARCH_CHIPS.find((c) => c.id === activeChipId) || null,
    [activeChipId]
  );

  const matchesSearchOrChip = useCallback(
    (haystack: string): boolean => {
      if (query.trim() && !smartMatch(haystack, query)) return false;
      if (activeChip && activeChip.keywords.length > 0) {
        const lower = haystack
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return activeChip.keywords.some((kw) => lower.includes(kw));
      }
      return true;
    },
    [query, activeChip]
  );

  const isFilteringSearch = Boolean(query.trim() || (activeChip && activeChip.keywords.length > 0));

  const groupedKidsMovies = useMemo(() => {
    const grouped = groupVodItems(kidsMovies, groupDuplicates);
    if (!isFilteringSearch) return grouped;
    return grouped.filter((m) =>
      matchesSearchOrChip(`${m.cleanTitle} ${m.categoryName} ${m.plot || ''}`)
    );
  }, [kidsMovies, groupDuplicates, isFilteringSearch, matchesSearchOrChip]);

  const groupedKidsChannels = useMemo(() => {
    const grouped = groupLiveChannels(kidsChannels, groupDuplicates);
    if (!isFilteringSearch) return grouped;
    return grouped.filter((c) => matchesSearchOrChip(`${c.cleanName} ${c.categoryName}`));
  }, [kidsChannels, groupDuplicates, isFilteringSearch, matchesSearchOrChip]);

  const filteredKidsSeries = useMemo(() => {
    if (!isFilteringSearch) return kidsSeries;
    return kidsSeries.filter((s) =>
      matchesSearchOrChip(`${s.name} ${s.categoryName} ${s.genre || ''} ${s.plot || ''}`)
    );
  }, [kidsSeries, isFilteringSearch, matchesSearchOrChip]);

  const groupedBiblicalMovies = useMemo(() => {
    const grouped = groupVodItems(biblicalMovies, groupDuplicates);
    if (!isFilteringSearch) return grouped;
    return grouped.filter((m) =>
      matchesSearchOrChip(`${m.cleanTitle} ${m.categoryName} ${m.plot || ''}`)
    );
  }, [biblicalMovies, groupDuplicates, isFilteringSearch, matchesSearchOrChip]);

  const filteredBiblicalSeries = useMemo(() => {
    if (!isFilteringSearch) return biblicalSeries;
    return biblicalSeries.filter((s) =>
      matchesSearchOrChip(`${s.name} ${s.categoryName} ${s.genre || ''} ${s.plot || ''}`)
    );
  }, [biblicalSeries, isFilteringSearch, matchesSearchOrChip]);

  const groupedBiblicalChannels = useMemo(() => {
    const grouped = groupLiveChannels(biblicalChannels, groupDuplicates);
    if (!isFilteringSearch) return grouped;
    return grouped.filter((c) => matchesSearchOrChip(`${c.cleanName} ${c.categoryName}`));
  }, [biblicalChannels, groupDuplicates, isFilteringSearch, matchesSearchOrChip]);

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

    return [...movieCandidates, ...seriesCandidates].sort((a, b) => b.score - a.score).slice(0, 10);
  }, [groupedKidsMovies, filteredKidsSeries, biblicalMovies, biblicalSeries, dayKey]);

  const topKidsMovies = useMemo(() => {
    return [...groupedKidsMovies]
      .sort((a, b) => {
        const scoreA =
          (parseFloat(a.rating || '0') || 5) * 4 + kidsDailyHash(`top-${a.groupKey}`, dayKey) * 14;
        const scoreB =
          (parseFloat(b.rating || '0') || 5) * 4 + kidsDailyHash(`top-${b.groupKey}`, dayKey) * 14;
        return scoreB - scoreA;
      })
      .slice(0, 18);
  }, [groupedKidsMovies, dayKey]);

  // Auto-advance Hero every 15s
  useEffect(() => {
    if (
      heroSlides.length <= 1 ||
      tab !== 'all' ||
      isFilteringSearch ||
      searchOpen ||
      openSeries ||
      pinModal ||
      filterModalMode ||
      foldersModalOpen
    ) {
      return;
    }
    const t = window.setInterval(() => {
      setHeroIdx((i) => (i + 1) % heroSlides.length);
    }, KIDS_HERO_INTERVAL_MS);
    return () => window.clearInterval(t);
  }, [
    heroSlides.length,
    tab,
    isFilteringSearch,
    searchOpen,
    openSeries,
    pinModal,
    filterModalMode,
    foldersModalOpen,
  ]);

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

  const handleFilterButtonClick = () => {
    if (requiresPinToExit) {
      // Protect filter weakening behind the Parental PIN!
      setPinInput('');
      setPinError(null);
      setPinModal('unlock_filter');
    } else {
      setFilterModalMode('change_filter');
    }
  };

  const handleFoldersButtonClick = () => {
    if (requiresPinToExit) {
      setPinInput('');
      setPinError(null);
      setPinModal('unlock_folders');
    } else {
      setFoldersQuery('');
      setFoldersModalOpen(true);
    }
  };

  // TV Back button behavior inside Kids
  useEffect(() => {
    const onTvBack = (ev: Event) => {
      if (pinModal) {
        ev.preventDefault();
        setPinModal(null);
        return;
      }
      if (foldersModalOpen) {
        ev.preventDefault();
        setFoldersModalOpen(false);
        return;
      }
      if (filterModalMode === 'change_filter') {
        ev.preventDefault();
        setFilterModalMode(null);
        return;
      }
      if (filterModalMode === 'enter_kids') {
        ev.preventDefault();
        if (!isStrictlyLocked) {
          setFilterModalMode(null);
          onExitKids();
        }
        return;
      }
      if (openSeries) {
        ev.preventDefault();
        closeSeriesAndRestoreFocus();
        return;
      }
      if (searchOpen || isFilteringSearch) {
        ev.preventDefault();
        setQuery('');
        setActiveChipId(null);
        setSearchOpen(false);
        return;
      }
      if (tab !== 'all') {
        ev.preventDefault();
        setTab('all');
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
      ev.preventDefault();
      handleExitRequest();
    };
    window.addEventListener('vistuno:tv-back', onTvBack);
    return () => window.removeEventListener('vistuno:tv-back', onTvBack);
  }, [
    pinModal,
    foldersModalOpen,
    filterModalMode,
    isStrictlyLocked,
    onExitKids,
    openSeries,
    searchOpen,
    isFilteringSearch,
    tab,
    closeSeriesAndRestoreFocus,
    handleExitRequest,
  ]);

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

    if (pinModal === 'unlock_filter') {
      setPinModal(null);
      setPinInput('');
      setFilterModalMode('change_filter');
      return;
    }

    if (pinModal === 'unlock_folders') {
      setPinModal(null);
      setPinInput('');
      setFoldersQuery('');
      setFoldersModalOpen(true);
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
  }, [
    pinInput,
    pinModal,
    parentalPin,
    onSaveParentalPin,
    onSetKidsLocked,
    isKidsProfile,
    onSwitchProfile,
    onExitKids,
  ]);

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
      onSetKidsLocked(true);
    } else {
      setPinModal('setup_and_lock');
    }
  };

  const handleSelectQuickChip = (chip: KidsQuickSearchChip) => {
    if (chip.switchTab) {
      setQuery('');
      setActiveChipId(null);
      setSearchOpen(false);
      setTab(chip.switchTab);
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    setActiveChipId((prev) => (prev === chip.id ? null : chip.id));
  };

  const totalKidsItems =
    groupedKidsMovies.length + filteredKidsSeries.length + groupedKidsChannels.length;

  const tabOptions: {
    id: KidsTab;
    label: string;
    assetPath: string;
    fallbackIcon: React.ReactNode;
    accent?: 'gold';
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
        className={`kids-card group text-left cursor-pointer flex flex-col rounded-[22px] ${
          railMode ? 'shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]' : 'w-full'
        }`}
      >
        <div className="aspect-[2/3] w-full relative">
          {/* Inner Poster tucked seamlessly behind the 3D ornamental PNG frame */}
          <div
            className="absolute inset-[3.2%_4.4%] rounded-[15px] overflow-hidden shadow-md"
            style={{ backgroundColor: activeWorld.surfaceBg }}
          >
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
          </div>

          {/* 3D World Ornamental PNG Frame (clouds, forest vines, galaxy planet, ocean bubbles & shell) */}
          <KidsOptionalPng
            assetPath={activeWorld.cardFramePng}
            className="absolute inset-0 w-full h-full object-fill z-10 drop-shadow-[0_8px_16px_rgba(0,0,0,0.42)]"
          />

          {isBiblicalBadge && (
            <span className="absolute top-3.5 left-3.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-[#1b1404] text-[9px] font-extrabold uppercase tracking-wider shadow">
              Bíblico
            </span>
          )}

          {g.rating && parseFloat(g.rating) > 0 && (
            <span className="absolute bottom-3.5 right-3.5 z-20 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-black/80 text-amber-300 text-[10px] font-bold font-mono-meta shadow">
              <Star size={10} weight="fill" />
              {parseFloat(g.rating).toFixed(1)}
            </span>
          )}
        </div>

        <div className="pt-2 px-1">
          <p className="text-xs sm:text-[13px] font-bold text-white line-clamp-2 leading-snug">
            {g.cleanTitle}
          </p>
          <p className="text-[11px] text-white/60 mt-0.5 truncate">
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
        className={`kids-card group text-left cursor-pointer flex flex-col rounded-[22px] ${
          railMode ? 'shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]' : 'w-full'
        }`}
      >
        <div className="aspect-[2/3] w-full relative">
          {/* Inner Poster tucked seamlessly behind the 3D ornamental PNG frame */}
          <div
            className="absolute inset-[3.2%_4.4%] rounded-[15px] overflow-hidden shadow-md"
            style={{ backgroundColor: activeWorld.surfaceBg }}
          >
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

          {/* 3D World Ornamental PNG Frame */}
          <KidsOptionalPng
            assetPath={activeWorld.cardFramePng}
            className="absolute inset-0 w-full h-full object-fill z-10 drop-shadow-[0_8px_16px_rgba(0,0,0,0.42)]"
          />

          {isBiblicalBadge && (
            <span className="absolute top-3.5 left-3.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-[#1b1404] text-[9px] font-extrabold uppercase tracking-wider shadow">
              Bíblico
            </span>
          )}
        </div>

        <div className="pt-2 px-1">
          <p className="text-xs sm:text-[13px] font-bold text-white line-clamp-2 leading-snug">
            {s.name}
          </p>
          <p className="text-[11px] text-white/60 mt-0.5 truncate">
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
      className={`kids-card group flex items-center gap-3.5 p-3 rounded-[20px] border-2 text-left transition cursor-pointer ${
        railMode ? 'shrink-0 w-[252px] sm:w-[276px]' : 'w-full'
      }`}
      style={{
        backgroundColor: activeWorld.surfaceBg,
        borderColor: activeWorld.borderColor,
      }}
    >
      <div className="w-14 h-11 rounded-[12px] bg-black/35 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
        {g.logo ? (
          <img src={g.logo} alt={g.cleanName} className="w-full h-full object-contain p-1.5" />
        ) : (
          <Television size={20} weight="duotone" style={{ color: activeWorld.accentHex }} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-white truncate">{g.cleanName}</p>
        <p className="text-[11px] text-white/65 truncate mt-0.5 flex items-center gap-1.5">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: activeWorld.accentHex }}
          />
          {g.variants.length > 1 ? `${g.variants.length} sinais` : 'Ao vivo'}
        </p>
      </div>
      <span
        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
        style={{
          background: activeWorld.buttonGradient,
          color: activeWorld.accentFg,
        }}
      >
        <Play size={14} weight="fill" className="ml-0.5" />
      </span>
    </button>
  );

  const bgImageUrl = resolveKidsAssetUrl(activeWorld.imagePath);
  const bgImageBroken = Boolean(bgImgFailedMap[activeWorld.id]);
  const filterMeta = KIDS_FILTER_LEVEL_META[filterLevel];

  // Dynamic CSS theme variables driven 100% by the chosen Kids World
  const worldCssVars = {
    '--kids-accent': activeWorld.accentHex,
    '--kids-accent-2': activeWorld.secondaryHex,
    '--kids-accent-fg': activeWorld.accentFg,
    '--kids-surface': activeWorld.surfaceBg,
    '--kids-surface-2': activeWorld.surfaceElevated,
    '--kids-border': activeWorld.borderColor,
    '--kids-glow': activeWorld.glowHex,
    '--kids-badge-bg': activeWorld.badgeBg,
    '--kids-btn-grad': activeWorld.buttonGradient,
    backgroundImage: activeWorld.fallbackGradient,
  } as React.CSSProperties;

  return (
    <div
      className="flex-1 flex flex-col min-h-0 kids-universe-bg overflow-hidden text-white relative transition-colors duration-500"
      style={worldCssVars}
    >
      {/* ILLUSTRATED KIDS WORLD BACKGROUND LAYER */}
      {!bgImageBroken && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
          <img
            key={activeWorld.id}
            src={bgImageUrl}
            alt=""
            onError={() =>
              setBgImgFailedMap((prev) => ({ ...prev, [activeWorld.id]: true }))
            }
            className="w-full h-full object-cover object-center opacity-68 transition-opacity duration-700"
          />
          <div
            className="absolute inset-0 transition-all duration-500"
            style={{
              background: `linear-gradient(180deg, ${activeWorld.heroTint.replace('0.92', '0.36')} 0%, ${activeWorld.heroTint.replace('0.92', '0.56')} 48%, ${activeWorld.heroTint.replace('0.92', '0.84')} 100%)`,
            }}
          />
        </div>
      )}

      {/* FIXED TOP KIDS NAVIGATION BAR — World-Themed + Playful Ornaments */}
      <div data-tv-zone="nav" className="shrink-0 px-3 sm:px-6 pt-3 pb-2 pt-safe z-30 relative">
        <header
          className="relative rounded-[26px] backdrop-blur-xl border-2 px-4 sm:px-5 py-2.5 flex flex-col gap-2.5 transition-all duration-500"
          style={{
            backgroundColor: activeWorld.headerBg,
            borderColor: activeWorld.borderColor,
            boxShadow: `0 14px 36px rgba(0,0,0,0.45), 0 0 28px ${activeWorld.glowHex}`,
          }}
        >
          <KidsHeaderOrnaments
            worldId={activeWorld.id}
            accentHex={activeWorld.accentHex}
            secondaryHex={activeWorld.secondaryHex}
            ornamentPngPath={activeWorld.headerOrnamentPng}
          />

          <div className="relative z-10 flex items-center justify-between gap-2.5">
            {/* Kids 3D Logo */}
            <div className="flex items-center gap-2.5 min-w-0">
              <VistunoKidsLogo size="md" />
            </div>

            {/* Center Simple Playful Tabs (Desktop / TV) */}
            <nav className="hidden lg:flex items-center gap-1.5">
              {tabOptions.map((item) => {
                const active = tab === item.id && !searchOpen;
                const isGold = item.accent === 'gold';
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => {
                      setSearchOpen(false);
                      setQuery('');
                      setActiveChipId(null);
                      setTab(item.id);
                      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                    }}
                    className="kids-nav-btn relative inline-flex items-center gap-2 px-4 py-2 rounded-[16px] text-[13px] font-bold cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? isGold
                          ? 'rgba(251, 191, 36, 0.22)'
                          : activeWorld.surfaceElevated
                        : 'transparent',
                      color: active
                        ? isGold
                          ? '#FDE68A'
                          : '#FFFFFF'
                        : 'rgba(255,255,255,0.74)',
                      border: active
                        ? `1.5px solid ${isGold ? 'rgba(251,191,36,0.45)' : activeWorld.borderColor}`
                        : '1.5px solid transparent',
                    }}
                  >
                    <KidsIconSlot
                      assetPath={item.assetPath}
                      alt={item.label}
                      fallback={item.fallbackIcon}
                      sizeClass="w-6 h-6"
                    />
                    <span>{item.label}</span>
                    {active && (
                      <span
                        className="absolute bottom-0.5 left-4 right-4 h-[3px] rounded-full"
                        style={{
                          background: isGold
                            ? 'linear-gradient(90deg, #FBBF24 0%, #FDE68A 100%)'
                            : activeWorld.barGradient,
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right Controls: Search Toggle + 3-Level Filter + World Switcher + PIN + Exit */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Kid-Friendly Search Toggle */}
              <button
                type="button"
                data-focusable="true"
                onClick={() => {
                  setSearchOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      window.setTimeout(() => searchInputRef.current?.focus(), 60);
                    } else {
                      setQuery('');
                      setActiveChipId(null);
                    }
                    return next;
                  });
                }}
                title="Buscar desenhos, séries ou temas infantis"
                className="kids-nav-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[14px] border text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor:
                    searchOpen || isFilteringSearch
                      ? activeWorld.badgeBg
                      : activeWorld.surfaceBg,
                  borderColor:
                    searchOpen || isFilteringSearch
                      ? activeWorld.accentHex
                      : activeWorld.borderColor,
                  color:
                    searchOpen || isFilteringSearch ? activeWorld.badgeText : '#FFFFFF',
                }}
              >
                <MagnifyingGlass size={15} weight="bold" />
                <span className="hidden sm:inline">Buscar</span>
              </button>

              {/* 3-Level Kids Filter Selector */}
              <button
                type="button"
                data-focusable="true"
                onClick={handleFilterButtonClick}
                title={`Filtro Kids: ${filterMeta.label} (${filterMeta.ageHint}) — clique para alterar`}
                className="kids-nav-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-[14px] border text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: activeWorld.surfaceBg,
                  borderColor: activeWorld.borderColor,
                }}
              >
                <ShieldStar size={15} weight="fill" style={{ color: filterMeta.badgeColor }} />
                <span className="hidden xl:inline text-white/90">{filterMeta.shortLabel}</span>
              </button>

              {/* Parent-Controlled Kids Folders Manager (PIN-protected when PIN exists) */}
              <button
                type="button"
                data-focusable="true"
                onClick={handleFoldersButtonClick}
                title="Gerenciar pastas permitidas ou ocultas no Kids"
                className="kids-nav-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-[14px] border text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor:
                    customFoldersCount > 0 ? activeWorld.badgeBg : activeWorld.surfaceBg,
                  borderColor:
                    customFoldersCount > 0 ? activeWorld.accentHex : activeWorld.borderColor,
                }}
              >
                <FolderOpen size={15} weight="duotone" className="text-amber-300" />
                <span className="hidden xl:inline text-white/90">
                  Pastas{customFoldersCount > 0 ? ` (${customFoldersCount})` : ''}
                </span>
              </button>

              {/* Cycle Illustrated Kids World (repaints entire design!) */}
              <button
                type="button"
                data-focusable="true"
                onClick={cycleBackdrop}
                title={`Tema Kids: ${activeWorld.label} (clique para trocar cenário e cores)`}
                className="kids-nav-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-[14px] border text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: activeWorld.surfaceBg,
                  borderColor: activeWorld.borderColor,
                }}
              >
                <Palette size={15} weight="duotone" style={{ color: activeWorld.secondaryHex }} />
                <span className="hidden xl:inline text-white/90">{activeWorld.shortLabel}</span>
              </button>

              {/* Setup PIN (only when user hasn't created a PIN yet) */}
              {!requiresPinToExit && (
                <button
                  type="button"
                  data-focusable="true"
                  onClick={handleOpenSetupPin}
                  title="Criar PIN de 4 dígitos para proteger a saída do Kids"
                  className="kids-nav-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-[14px] border text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: activeWorld.surfaceBg,
                    borderColor: activeWorld.borderColor,
                  }}
                >
                  <KidsIconSlot
                    assetPath={KIDS_CUSTOM_ASSETS.icons.pin}
                    alt="PIN"
                    fallback={<LockKey size={15} weight="duotone" style={{ color: activeWorld.accentHex }} />}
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
                className="kids-nav-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-[14px] text-xs font-extrabold cursor-pointer"
                style={{
                  background: activeWorld.buttonGradient,
                  color: activeWorld.accentFg,
                  boxShadow: `0 6px 20px ${activeWorld.glowHex}`,
                }}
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

          {/* Mobile / Tablet Secondary Tabs Row */}
          <div className="relative z-10 flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pt-1.5 border-t border-white/10">
            {tabOptions.map((item) => {
              const active = tab === item.id && !searchOpen;
              const isGold = item.accent === 'gold';
              return (
                <button
                  key={item.id}
                  type="button"
                  data-focusable="true"
                  onClick={() => {
                    setSearchOpen(false);
                    setQuery('');
                    setActiveChipId(null);
                    setTab(item.id);
                    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  className="kids-nav-btn shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[12px] text-xs font-bold cursor-pointer"
                  style={{
                    background: active
                      ? isGold
                        ? 'linear-gradient(135deg, #FBBF24 0%, #F59E0B 100%)'
                        : activeWorld.buttonGradient
                      : 'rgba(0,0,0,0.28)',
                    color: active ? (isGold ? '#1b1404' : activeWorld.accentFg) : 'rgba(255,255,255,0.78)',
                  }}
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
        </header>

        {/* KID-FRIENDLY EXPANDABLE SEARCH & VISUAL TOPIC CHIPS DRAWER */}
        {searchOpen && (
          <div
            className="mt-2.5 rounded-[22px] border-2 backdrop-blur-xl p-4 space-y-3.5 shadow-[0_20px_48px_rgba(0,0,0,0.52)]"
            style={{
              backgroundColor: activeWorld.headerBg,
              borderColor: activeWorld.borderColor,
            }}
          >
            <div className="flex items-center gap-2.5">
              <div className="relative flex-1">
                <MagnifyingGlass
                  size={18}
                  weight="bold"
                  className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: activeWorld.accentHex }}
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Digite o nome de um desenho, personagem ou filme infantil..."
                  className="w-full pl-11 pr-10 py-3 rounded-[16px] bg-black/35 border-2 text-sm text-white placeholder-white/50 focus:outline-none"
                  style={{
                    borderColor: query ? activeWorld.accentHex : activeWorld.borderColor,
                  }}
                />
                {(query || activeChipId) && (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => {
                      setQuery('');
                      setActiveChipId(null);
                    }}
                    className="kids-nav-btn absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X size={14} weight="bold" />
                  </button>
                )}
              </div>

              <button
                type="button"
                data-focusable="true"
                onClick={() => {
                  setQuery('');
                  setActiveChipId(null);
                  setSearchOpen(false);
                }}
                className="kids-nav-btn px-4 py-3 rounded-[16px] bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer shrink-0"
              >
                Fechar
              </button>
            </div>

            {/* 1-Click Visual Topic Chips (Zero Typing Needed on TV Remote!) */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/55 mr-1">
                Explorar por tema:
              </span>
              {KIDS_QUICK_SEARCH_CHIPS.map((chip) => {
                const selected = activeChipId === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => handleSelectQuickChip(chip)}
                    className="kids-nav-btn px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer"
                    style={{
                      background: selected ? activeWorld.buttonGradient : 'rgba(0,0,0,0.32)',
                      color: selected ? activeWorld.accentFg : '#FFFFFF',
                      borderColor: selected ? activeWorld.accentHex : activeWorld.borderColor,
                    }}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* KIDS CATALOG BODY — 120fps D-Pad Zone */}
      <div
        ref={scrollContainerRef}
        data-tv-zone="content"
        className="flex-1 overflow-y-auto relative z-10 pb-16"
      >
        {totalKidsItems === 0 && tab !== 'biblical' ? (
          <div className="px-4 sm:px-8 pt-6">
            <div
              className="relative py-12 text-center max-w-xl mx-auto space-y-4 rounded-[28px] backdrop-blur-md border-2 p-8 overflow-hidden"
              style={{
                backgroundColor: activeWorld.surfaceBg,
                borderColor: activeWorld.borderColor,
              }}
            >
              {/* Grounded cozy bunny buddy inside empty card */}
              <div className="relative flex justify-center">
                <div
                  className="absolute bottom-0 w-36 h-10 rounded-full blur-xl opacity-55"
                  style={{ backgroundColor: activeWorld.accentHex }}
                />
                <KidsOptionalPng
                  assetPath={KIDS_CUSTOM_ASSETS.characters.bunny}
                  alt="Coelhinho Kids"
                  className="relative z-10 w-28 h-auto drop-shadow-[0_12px_20px_rgba(0,0,0,0.45)]"
                />
              </div>

              <h3 className="font-display text-xl font-extrabold text-white">
                {isFilteringSearch
                  ? 'Nenhum desenho encontrado para essa busca'
                  : 'Nenhum conteúdo infantil encontrado neste nível de filtro'}
              </h3>
              <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                {isFilteringSearch
                  ? 'Tente outro nome ou escolha um dos temas rápidos acima.'
                  : `Você está no nível ${filterMeta.label}. Experimente alternar para Moderado ou Amplo Seguro para liberar mais desenhos e filmes de família da sua lista!`}
              </p>

              <div className="flex items-center justify-center gap-3 flex-wrap pt-1">
                {isFilteringSearch && (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => {
                      setQuery('');
                      setActiveChipId(null);
                    }}
                    className="kids-nav-btn inline-flex items-center gap-1.5 px-5 py-2.5 rounded-[14px] text-xs font-extrabold cursor-pointer"
                    style={{
                      background: activeWorld.buttonGradient,
                      color: activeWorld.accentFg,
                    }}
                  >
                    Limpar busca
                  </button>
                )}
                {filterLevel !== 'leve' && (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={handleFilterButtonClick}
                    className="kids-nav-btn inline-flex items-center gap-1.5 px-5 py-2.5 rounded-[14px] bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white cursor-pointer"
                  >
                    <ShieldStar size={15} weight="fill" style={{ color: activeWorld.secondaryHex }} />
                    Ajustar nível do filtro
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* FULL-BLEED WORLD-THEMED KIDS HERO (Clean cinema framing — zero randomly pasted stickers) */}
            {!isFilteringSearch && tab === 'all' && activeHero && (
              <section className="px-4 sm:px-8 pt-1 mb-7">
                <div
                  className="relative w-full min-h-[340px] sm:min-h-[395px] lg:min-h-[445px] rounded-[28px] border-2 flex items-end overflow-hidden"
                  style={{
                    borderColor: activeWorld.borderColor,
                    boxShadow: `0 22px 54px rgba(0,0,0,0.48), 0 0 36px ${activeWorld.glowHex}`,
                  }}
                >
                  {/* Feathered Luminous Full-Bleed Artwork */}
                  {(activeHero.backdrop || activeHero.poster) && (
                    <div className="absolute inset-0 overflow-hidden pointer-events-none">
                      <img
                        key={`kh-bg-${activeHero.id}`}
                        src={activeHero.backdrop || activeHero.poster}
                        alt=""
                        aria-hidden="true"
                        className="w-full h-full object-cover object-[center_22%] brightness-[1.08] contrast-[1.04] scale-[1.01] transition-opacity duration-500"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background: `linear-gradient(92deg, ${activeWorld.heroTint} 0%, ${activeWorld.heroTint.replace('0.92', '0.66')} 44%, ${activeWorld.heroTint.replace('0.92', '0.18')} 76%, transparent 100%)`,
                        }}
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background: `linear-gradient(180deg, transparent 0%, transparent 45%, ${activeWorld.heroTint} 100%)`,
                        }}
                      />
                    </div>
                  )}

                  {/* Top decorative world accent shimmer */}
                  <div
                    className="pointer-events-none absolute top-0 left-12 right-12 h-[2.5px] rounded-full opacity-80 z-10"
                    style={{ background: activeWorld.barGradient }}
                  />

                  {/* Hero Foreground Content */}
                  <div
                    key={activeHero.id}
                    className="relative z-20 w-full px-6 sm:px-9 lg:px-12 pb-8 pt-14 flex flex-col gap-3.5 max-w-3xl"
                  >
                    <div className="flex items-center gap-2.5 flex-wrap text-xs font-bold font-mono-meta">
                      <span
                        className="px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-[0.12em] border"
                        style={{
                          backgroundColor: activeHero.isBiblical
                            ? 'rgba(251, 191, 36, 0.22)'
                            : activeWorld.badgeBg,
                          color: activeHero.isBiblical ? '#FDE68A' : activeWorld.badgeText,
                          borderColor: activeHero.isBiblical
                            ? 'rgba(251, 191, 36, 0.45)'
                            : activeWorld.borderColor,
                        }}
                      >
                        {activeHero.isBiblical
                          ? 'Destaque Bíblico'
                          : activeHero.kind === 'series'
                            ? 'Série Kids'
                            : 'Destaque Kids'}
                      </span>
                      {activeHero.year && <span className="text-white/85">{activeHero.year}</span>}
                      <span className="text-white/65">{activeHero.categoryName}</span>
                      {activeHero.rating && parseFloat(activeHero.rating) > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                          <Star size={12} weight="fill" />
                          {parseFloat(activeHero.rating).toFixed(1)}
                        </span>
                      )}
                    </div>

                    <h1
                      className="font-display font-extrabold text-white leading-[1.03] tracking-[-0.03em] drop-shadow-[0_4px_20px_rgba(0,0,0,0.55)]"
                      style={{ fontSize: 'clamp(1.85rem, 4.1vw, 3.3rem)' }}
                    >
                      {activeHero.title}
                    </h1>

                    {activeHero.plot && (
                      <p className="text-xs sm:text-sm text-white/85 line-clamp-2 max-w-xl leading-relaxed drop-shadow">
                        {activeHero.plot}
                      </p>
                    )}

                    {/* Actions + Direct D-Pad Navigable Hero Progress Bars */}
                    <div className="pt-1 flex items-center justify-between gap-4 flex-wrap">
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
                        className="kids-nav-btn inline-flex items-center gap-2.5 px-7 py-3.5 rounded-[16px] font-display text-sm font-extrabold cursor-pointer"
                        style={{
                          background: activeWorld.buttonGradient,
                          color: activeWorld.accentFg,
                          boxShadow: `0 12px 28px ${activeWorld.glowHex}`,
                        }}
                      >
                        <Play size={17} weight="fill" />
                        <span>{activeHero.kind === 'series' ? 'Ver Episódios' : 'Assistir Agora'}</span>
                      </button>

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
                                  isCurrent ? 'w-10' : 'w-2.5 bg-white/30 hover:bg-white/60'
                                }`}
                                style={isCurrent ? { background: activeWorld.barGradient } : undefined}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* KIDS HOME RAILS (`Início`) */}
            {tab === 'all' && !isFilteringSearch ? (
              <div className="px-4 sm:px-8 space-y-9">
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
                          className="kids-card group shrink-0 w-[228px] sm:w-[254px] text-left cursor-pointer rounded-[20px]"
                        >
                          <div
                            className="relative aspect-video w-full rounded-[20px] overflow-hidden border-2"
                            style={{
                              backgroundColor: activeWorld.surfaceBg,
                              borderColor: activeWorld.borderColor,
                            }}
                          >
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
                            <span
                              className="absolute bottom-2.5 left-2.5 w-8 h-8 rounded-full flex items-center justify-center shadow"
                              style={{
                                background: activeWorld.buttonGradient,
                                color: activeWorld.accentFg,
                              }}
                            >
                              <Play size={14} weight="fill" className="ml-0.5" />
                            </span>
                            {pct > 0 && (
                              <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/55">
                                <div
                                  className="h-full"
                                  style={{ width: `${pct}%`, background: activeWorld.barGradient }}
                                />
                              </div>
                            )}
                          </div>
                          <p className="text-xs sm:text-[13px] font-bold text-white truncate mt-2 px-0.5">
                            {entry.title}
                          </p>
                          <p className="text-[11px] text-white/55 truncate px-0.5">{entry.subtitle}</p>
                        </button>
                      );
                    })}
                  </ScrollRail>
                )}

                {/* Top Desenhos & Animações */}
                {topKidsMovies.length > 0 && (
                  <ScrollRail
                    title="Top Desenhos & Filmes"
                    actionLabel={groupedKidsMovies.length > 10 ? 'Ver todos' : undefined}
                    onAction={groupedKidsMovies.length > 10 ? () => setTab('movies') : undefined}
                  >
                    {topKidsMovies.map((g) => renderMovieCard(g, true, 'top-km'))}
                  </ScrollRail>
                )}

                {/* DEDICATED DESENHOS BÍBLICOS STORYBOOK SECTION */}
                {totalBiblicalCount > 0 ? (
                  <div
                    className="rounded-[28px] p-5 sm:p-6 border-2 relative overflow-hidden"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(251,191,36,0.14) 0%, rgba(20,30,72,0.88) 55%, rgba(14,22,56,0.92) 100%)',
                      borderColor: 'rgba(251, 191, 36, 0.32)',
                    }}
                  >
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
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => {
                      setTab('biblical');
                      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                    }}
                    className="kids-card relative w-full text-left rounded-[26px] p-5 sm:p-6 border-2 overflow-hidden flex items-center justify-between gap-4 cursor-pointer"
                    style={{
                      borderColor: 'rgba(251, 191, 36, 0.35)',
                      backgroundColor: activeWorld.surfaceBg,
                    }}
                  >
                    {!biblicalBannerFailed && (
                      <>
                        <img
                          src={resolveKidsAssetUrl(KIDS_CUSTOM_ASSETS.bannerBiblicos)}
                          alt=""
                          aria-hidden="true"
                          onError={() => setBiblicalBannerFailed(true)}
                          className="absolute inset-0 w-full h-full object-cover object-right opacity-45"
                        />
                        <div
                          className="absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(92deg, rgba(16,22,56,0.95) 0%, rgba(16,22,56,0.75) 56%, rgba(16,22,56,0.22) 100%)',
                          }}
                        />
                      </>
                    )}
                    <div className="relative z-10 flex items-center gap-4 min-w-0">
                      <KidsIconSlot
                        assetPath={KIDS_CUSTOM_ASSETS.icons.biblical}
                        alt="Bíblicos"
                        fallback={<BookOpenText size={28} weight="duotone" className="text-amber-300" />}
                        sizeClass="w-11 h-11"
                      />
                      <div className="min-w-0">
                        <p className="font-display text-base sm:text-lg font-extrabold text-amber-200">
                          Espaço Desenhos Bíblicos
                        </p>
                        <p className="text-xs text-white/75 truncate">
                          Histórias bíblicas animadas e educativas filtradas automaticamente da sua lista
                        </p>
                      </div>
                    </div>
                  </button>
                )}

                {/* Séries Kids */}
                {filteredKidsSeries.length > 0 && (
                  <ScrollRail
                    title="Séries Infantis"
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
                    actionLabel={groupedKidsChannels.length > 6 ? 'Ver todos' : undefined}
                    onAction={groupedKidsChannels.length > 6 ? () => setTab('live') : undefined}
                  >
                    {groupedKidsChannels.slice(0, 18).map((g) => renderLiveCard(g, true))}
                  </ScrollRail>
                )}
              </div>
            ) : tab === 'biblical' ? (
              /* DEDICATED DESENHOS BÍBLICOS TAB (Noah's Ark Banner + Grounded Lamb & Dove) */
              <div className="px-4 sm:px-8 pt-2 space-y-8">
                <section
                  className="relative rounded-[28px] overflow-hidden border-2 p-6 sm:p-9 min-h-[210px] flex items-center justify-between gap-6"
                  style={{
                    borderColor: 'rgba(251, 191, 36, 0.38)',
                    backgroundColor: activeWorld.surfaceBg,
                  }}
                >
                  {!biblicalBannerFailed && (
                    <>
                      <img
                        src={resolveKidsAssetUrl(KIDS_CUSTOM_ASSETS.bannerBiblicos)}
                        alt=""
                        aria-hidden="true"
                        onError={() => setBiblicalBannerFailed(true)}
                        className="absolute inset-0 w-full h-full object-cover object-right opacity-75"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(92deg, rgba(14,20,52,0.95) 0%, rgba(14,20,52,0.72) 50%, rgba(14,20,52,0.12) 100%)',
                        }}
                      />
                    </>
                  )}

                  <div className="relative z-10 max-w-xl space-y-2.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/35 text-amber-200 text-[11px] font-bold uppercase tracking-wider">
                      <BookOpenText size={14} weight="fill" />
                      Sessão Especial VISTUNO KIDS
                    </span>
                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white drop-shadow">
                      Desenhos Bíblicos
                    </h2>
                    <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                      Histórias inspiradoras da Bíblia, aventuras de fé e animações cristãs seguras —
                      como Superbook, Midinho, Smilinguido, 3 Palavrinhas, A Arca de Noé e muito mais.
                    </p>
                  </div>
                </section>

                {totalBiblicalCount === 0 ? (
                  <div
                    className="rounded-[26px] border-2 p-10 text-center max-w-xl mx-auto space-y-3"
                    style={{
                      backgroundColor: activeWorld.surfaceBg,
                      borderColor: 'rgba(251, 191, 36, 0.28)',
                    }}
                  >
                    <div className="flex justify-center">
                      <KidsOptionalPng
                        assetPath={KIDS_CUSTOM_ASSETS.characters.doveLamb}
                        alt="Ovelhinha e Pombinha"
                        className="w-28 h-auto drop-shadow-[0_12px_20px_rgba(0,0,0,0.45)]"
                      />
                    </div>
                    <h3 className="font-display text-lg font-extrabold text-white">
                      Nenhum desenho bíblico encontrado nesta lista ainda
                    </h3>
                    <p className="text-xs sm:text-sm text-white/70 leading-relaxed">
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
                {isFilteringSearch && (
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <p className="text-xs sm:text-sm text-white/75 font-semibold">
                      Mostrando <strong className="text-white">{totalKidsItems}</strong> resultados
                      {activeChip ? ` em "${activeChip.label}"` : ''}
                      {query.trim() ? ` para "${query.trim()}"` : ''}
                    </p>
                  </div>
                )}

                {(tab === 'all' || tab === 'live') && groupedKidsChannels.length > 0 && (
                  <section>
                    <h2 className="font-display text-base sm:text-lg font-extrabold text-white mb-4 flex items-center gap-2">
                      <Television size={18} weight="duotone" style={{ color: activeWorld.accentHex }} />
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
                    <h2 className="font-display text-base sm:text-lg font-extrabold text-white mb-4 flex items-center gap-2">
                      <FilmSlate size={18} weight="duotone" style={{ color: activeWorld.accentHex }} />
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
                    <h2 className="font-display text-base sm:text-lg font-extrabold text-white mb-4 flex items-center gap-2">
                      <MonitorPlay size={18} weight="duotone" style={{ color: activeWorld.accentHex }} />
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

      {/* ALWAYS-SHOWN PARENTAL DISCLAIMER + 3-LEVEL KIDS SAFETY FILTER SELECTOR */}
      {filterModalMode && (
        <KidsSafetyNoticeModal
          context={filterModalMode}
          currentLevel={filterLevel}
          countsByLevel={countsByLevel}
          customFoldersCount={customFoldersCount}
          onConfirm={(chosenLevel) => {
            setFilterLevel(chosenLevel);
            saveKidsFilterLevel(chosenLevel);
            setFilterModalMode(null);
          }}
          onOpenFolders={() => {
            setFilterModalMode(null);
            handleFoldersButtonClick();
          }}
          onCancel={
            filterModalMode === 'change_filter'
              ? () => setFilterModalMode(null)
              : !isStrictlyLocked
                ? () => {
                    setFilterModalMode(null);
                    onExitKids();
                  }
                : undefined
          }
        />
      )}

      {/* PIN-PROTECTED KIDS FOLDER MANAGER MODAL ("Gerenciar Pastas do Kids") */}
      {foldersModalOpen && (
        <div
          className="fixed inset-0 z-[72] bg-black/84 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setFoldersModalOpen(false)}
        >
          <div
            data-tv-scope="modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="vistuno-modal-in w-full sm:max-w-2xl max-h-[88vh] rounded-t-[26px] sm:rounded-[26px] border-2 shadow-2xl overflow-hidden flex flex-col pb-safe sm:pb-0 text-white"
            style={{
              backgroundColor: activeWorld.headerBg,
              borderColor: activeWorld.borderColor,
            }}
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                  <FolderOpen size={22} weight="duotone" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-white truncate">
                    Gerenciar Pastas do VISTUNO KIDS
                  </h3>
                  <p className="text-[11.5px] text-white/65 truncate">
                    Libere ou oculte pastas específicas da sua lista (itens +18 permanecem bloqueados).
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-focusable="true"
                onClick={() => setFoldersModalOpen(false)}
                className="kids-nav-btn w-9 h-9 rounded-[12px] bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={18} weight="bold" />
              </button>
            </div>

            {/* Scope Tabs + Search + Reset */}
            <div className="px-5 py-3 border-b border-white/10 space-y-2.5 bg-black/20">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'movies', label: 'Filmes', icon: <FilmSlate size={14} weight="duotone" /> },
                      { id: 'series', label: 'Séries', icon: <MonitorPlay size={14} weight="duotone" /> },
                      { id: 'live', label: 'TV Ao Vivo', icon: <Television size={14} weight="duotone" /> },
                    ] as const
                  ).map((sc) => {
                    const active = foldersScope === sc.id;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        data-focusable="true"
                        onClick={() => setFoldersScope(sc.id)}
                        className="kids-nav-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[11px] text-xs font-bold cursor-pointer"
                        style={{
                          background: active ? activeWorld.buttonGradient : 'rgba(255,255,255,0.08)',
                          color: active ? activeWorld.accentFg : 'rgba(255,255,255,0.82)',
                        }}
                      >
                        {sc.icon}
                        <span>{sc.label}</span>
                      </button>
                    );
                  })}
                </div>

                {customFoldersCount > 0 && (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={resetFolderOverrides}
                    className="kids-nav-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-white/10 hover:bg-white/15 text-[11px] font-bold text-white/85 cursor-pointer"
                  >
                    <ArrowCounterClockwise size={13} weight="bold" />
                    <span>Restaurar padrão ({customFoldersCount})</span>
                  </button>
                )}
              </div>

              <div className="relative">
                <MagnifyingGlass
                  size={15}
                  weight="bold"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 pointer-events-none"
                />
                <input
                  type="text"
                  value={foldersQuery}
                  onChange={(e) => setFoldersQuery(e.target.value)}
                  placeholder="Filtrar nome da pasta..."
                  className="w-full pl-9 pr-8 py-2 rounded-[12px] bg-black/35 border border-white/15 text-xs text-white placeholder-white/45 focus:outline-none focus:border-white/40"
                />
                {foldersQuery && (
                  <button
                    type="button"
                    onClick={() => setFoldersQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/60 hover:text-white cursor-pointer"
                  >
                    <X size={14} weight="bold" />
                  </button>
                )}
              </div>
            </div>

            {/* Folder List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {folderRows.length === 0 ? (
                <p className="py-10 text-center text-xs text-white/60">
                  Nenhuma pasta encontrada nesta categoria.
                </p>
              ) : (
                folderRows.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    data-focusable="true"
                    onClick={() =>
                      toggleFolderVisibility(row.key, row.effectivelyVisible, row.autoVisible)
                    }
                    className="kids-nav-btn w-full flex items-center justify-between gap-3 px-4 py-3 rounded-[15px] border text-left cursor-pointer"
                    style={{
                      backgroundColor: row.effectivelyVisible
                        ? 'rgba(54, 229, 167, 0.11)'
                        : row.isManualBlocked
                          ? 'rgba(244, 63, 94, 0.12)'
                          : 'rgba(0, 0, 0, 0.25)',
                      borderColor: row.effectivelyVisible
                        ? 'rgba(54, 229, 167, 0.32)'
                        : row.isManualBlocked
                          ? 'rgba(244, 63, 94, 0.32)'
                          : 'rgba(255, 255, 255, 0.08)',
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-bold text-white truncate">{row.name}</p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap text-[11px]">
                        <span className="text-white/55 font-mono-meta">{row.totalCount} itens</span>
                        {row.isManualAllowed ? (
                          <span className="text-emerald-300 font-semibold">• Liberada pelos pais</span>
                        ) : row.isManualBlocked ? (
                          <span className="text-rose-300 font-semibold">• Oculta pelos pais</span>
                        ) : row.autoVisible ? (
                          <span className="text-sky-300 font-semibold">
                            • Automática ({filterMeta.shortLabel})
                          </span>
                        ) : (
                          <span className="text-white/45">• Oculta pelo filtro automático</span>
                        )}
                      </div>
                    </div>

                    <span
                      className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[11px] font-extrabold ${
                        row.effectivelyVisible
                          ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/35'
                          : 'bg-white/10 text-white/75 border border-white/15'
                      }`}
                    >
                      {row.effectivelyVisible ? (
                        <>
                          <Eye size={14} weight="fill" />
                          <span>Visível</span>
                        </>
                      ) : (
                        <>
                          <EyeSlash size={14} weight="regular" />
                          <span>Oculta</span>
                        </>
                      )}
                    </span>
                  </button>
                ))
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-end bg-black/20">
              <button
                type="button"
                data-focusable="true"
                onClick={() => setFoldersModalOpen(false)}
                className="kids-nav-btn inline-flex items-center gap-1.5 px-6 py-2.5 rounded-[12px] text-xs sm:text-sm font-extrabold cursor-pointer"
                style={{
                  background: activeWorld.buttonGradient,
                  color: activeWorld.accentFg,
                }}
              >
                <Check size={15} weight="bold" />
                <span>Concluir</span>
              </button>
            </div>
          </div>
        </div>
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
            className="vistuno-modal-in w-full sm:max-w-2xl max-h-[86vh] rounded-t-[24px] sm:rounded-[24px] border-2 shadow-2xl overflow-hidden flex flex-col pb-safe sm:pb-0"
            style={{
              backgroundColor: activeWorld.headerBg,
              borderColor: activeWorld.borderColor,
            }}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {openSeries.poster && (
                  <img
                    src={openSeries.poster}
                    alt={openSeries.name}
                    className="w-11 h-14 rounded-[12px] object-cover shrink-0 border border-white/15"
                  />
                )}
                <div className="min-w-0">
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-white truncate">
                    {openSeries.name}
                  </h3>
                  <p className="text-xs text-white/65 truncate">Escolha um episódio para assistir</p>
                </div>
              </div>
              <button
                type="button"
                data-focusable="true"
                onClick={closeSeriesAndRestoreFocus}
                className="kids-nav-btn w-9 h-9 rounded-[12px] bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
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
                    className="kids-nav-btn px-3.5 py-1.5 rounded-[11px] text-xs font-bold cursor-pointer shrink-0"
                    style={{
                      background:
                        selectedSeason === sn ? activeWorld.buttonGradient : 'rgba(0,0,0,0.32)',
                      color: selectedSeason === sn ? activeWorld.accentFg : 'rgba(255,255,255,0.8)',
                    }}
                  >
                    Temporada {sn}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {loadingSeries ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-white/75">
                  <CircleNotch
                    size={28}
                    weight="bold"
                    className="animate-spin"
                    style={{ color: activeWorld.accentHex }}
                  />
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
                    className="kids-card w-full flex items-center gap-3.5 p-3 rounded-[16px] bg-black/28 hover:bg-white/[0.08] border border-white/10 text-left transition cursor-pointer"
                  >
                    <div className="w-24 aspect-video rounded-[10px] bg-black/40 overflow-hidden shrink-0 relative flex items-center justify-center">
                      {ep.thumbnail || openSeries.poster ? (
                        <img
                          src={ep.thumbnail || openSeries.poster}
                          alt={ep.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Play size={18} weight="fill" style={{ color: activeWorld.accentHex }} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold" style={{ color: activeWorld.accentHex }}>
                        Episódio {ep.episodeNum}
                      </p>
                      <p className="text-sm font-bold text-white truncate mt-0.5">{ep.title}</p>
                      {ep.duration && (
                        <p className="text-[10px] text-white/55 mt-0.5">{ep.duration}</p>
                      )}
                    </div>
                    <span
                      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        background: activeWorld.buttonGradient,
                        color: activeWorld.accentFg,
                      }}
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
            className="vistuno-modal-in w-full max-w-sm rounded-[26px] border-2 p-6 shadow-2xl text-center"
            style={{
              backgroundColor: activeWorld.headerBg,
              borderColor: activeWorld.borderColor,
            }}
          >
            <div className="flex items-center justify-center mb-3">
              <KidsIconSlot
                assetPath={KIDS_CUSTOM_ASSETS.icons.pin}
                alt="PIN"
                fallback={
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center"
                    style={{ backgroundColor: activeWorld.badgeBg, color: activeWorld.accentHex }}
                  >
                    <LockKey size={26} weight="fill" />
                  </div>
                }
                sizeClass="w-14 h-14 drop-shadow-[0_10px_20px_rgba(0,0,0,0.45)]"
              />
            </div>
            <h3 className="font-display text-lg font-extrabold text-white">
              {pinModal === 'setup_and_lock'
                ? 'Criar PIN dos Pais (4 dígitos)'
                : pinModal === 'unlock_filter'
                  ? 'Digite o PIN para alterar o filtro'
                  : pinModal === 'unlock_folders'
                    ? 'Digite o PIN para gerenciar pastas'
                    : 'Digite o PIN para voltar ao VISTUNO'}
            </h3>
            <p className="text-xs text-white/70 mt-1">
              {pinModal === 'setup_and_lock'
                ? 'Com o PIN criado, só será possível sair do VISTUNO KIDS ou mudar o filtro com este código.'
                : 'Área protegida pelo PIN dos Pais.'}
            </p>

            <div className="flex items-center justify-center gap-3 my-5">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="w-11 h-12 rounded-[13px] border-2 flex items-center justify-center text-xl font-bold transition"
                  style={{
                    borderColor:
                      pinInput.length > idx ? activeWorld.accentHex : 'rgba(255,255,255,0.18)',
                    backgroundColor:
                      pinInput.length > idx ? activeWorld.badgeBg : 'rgba(0,0,0,0.32)',
                  }}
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
                  className="kids-pin-key h-12 rounded-[13px] bg-white/[0.1] text-base font-bold text-white cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                data-focusable="true"
                onClick={() => setPinModal(null)}
                className="kids-pin-key h-12 rounded-[13px] bg-black/30 text-xs font-semibold text-white/75 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                data-focusable="true"
                onClick={() => appendDigit('0')}
                className="kids-pin-key h-12 rounded-[13px] bg-white/[0.1] text-base font-bold text-white cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                data-focusable="true"
                onClick={() => setPinInput((p) => p.slice(0, -1))}
                className="kids-pin-key h-12 rounded-[13px] bg-black/30 text-xs font-semibold text-white/80 cursor-pointer"
              >
                Apagar
              </button>
            </div>

            <button
              type="button"
              data-focusable="true"
              onClick={handlePinConfirm}
              className="kids-nav-btn mt-5 w-full py-3 rounded-[14px] text-sm font-extrabold shadow-lg cursor-pointer"
              style={{
                background: activeWorld.buttonGradient,
                color: activeWorld.accentFg,
              }}
            >
              {pinModal === 'setup_and_lock' ? 'Salvar PIN e Proteger Kids' : 'Confirmar PIN'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
