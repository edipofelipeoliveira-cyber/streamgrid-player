import React, { useMemo, useState } from 'react';
import {
  FilmSlate,
  LockKey,
  LockKeyOpen,
  MagnifyingGlass,
  MonitorPlay,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Smiley,
  Sparkle,
  Star,
  Television,
  X,
} from '@phosphor-icons/react';
import type { CategoryItem, LiveChannel, SeriesItem, VodItem } from '../types/media';
import { filterKidsCatalog, isBlockedForKids } from '../utils/kidsFilter';
import { groupLiveChannels, groupVodItems, smartMatch } from '../utils/dedupe';
import { VistunoLogo } from './VistunoLogo';

interface KidsViewProps {
  liveCategories: CategoryItem[];
  vodCategories: CategoryItem[];
  seriesCategories: CategoryItem[];
  channels: LiveChannel[];
  movies: VodItem[];
  series: SeriesItem[];
  groupDuplicates: boolean;
  parentalPin: string;
  kidsLocked: boolean;
  onSaveParentalPin: (pin: string) => void;
  onSetKidsLocked: (locked: boolean) => void;
  onExitKids: () => void;
  onPlayChannel: (ch: LiveChannel) => void;
  onPlayMovie: (movie: VodItem, variantLabel?: string) => void;
  onOpenSeriesItem: (s: SeriesItem) => void;
}

type KidsTab = 'all' | 'movies' | 'series' | 'live';

const EXTRA_KIDS_CATS_KEY = 'vistuno_extra_kids_cats_v1';

export const KidsView: React.FC<KidsViewProps> = ({
  liveCategories,
  vodCategories,
  seriesCategories,
  channels,
  movies,
  series,
  groupDuplicates,
  parentalPin,
  kidsLocked,
  onSaveParentalPin,
  onSetKidsLocked,
  onExitKids,
  onPlayChannel,
  onPlayMovie,
  onOpenSeriesItem,
}) => {
  const [tab, setTab] = useState<KidsTab>('all');
  const [query, setQuery] = useState('');
  const [extraCatIds, setExtraCatIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(EXTRA_KIDS_CATS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Parental PIN modal state
  const [pinModal, setPinModal] = useState<'setup_and_lock' | 'unlock_exit' | 'unlock_config' | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [showCatPicker, setShowCatPicker] = useState(false);

  const extraSet = useMemo(() => new Set(extraCatIds), [extraCatIds]);

  const { kidsChannels, kidsMovies, kidsSeries } = useMemo(
    () => filterKidsCatalog(channels, movies, series, extraSet),
    [channels, movies, series, extraSet]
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

  const toggleExtraCategory = (id: string) => {
    setExtraCatIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem(EXTRA_KIDS_CATS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const openLockAction = () => {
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

  const openParentConfig = () => {
    if (kidsLocked && parentalPin) {
      setPinInput('');
      setPinError(null);
      setPinModal('unlock_config');
    } else {
      setShowCatPicker(true);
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
      onExitKids();
    } else if (pinModal === 'unlock_config') {
      setPinModal(null);
      setPinInput('');
      setShowCatPicker(true);
    }
  };

  const totalKidsItems = groupedKidsMovies.length + filteredKidsSeries.length + groupedKidsChannels.length;
  const safeSelectableCategories = useMemo(() => {
    const merged = [...liveCategories, ...vodCategories, ...seriesCategories];
    const seen = new Map<string, CategoryItem>();
    for (const c of merged) {
      if (!isBlockedForKids(c.name, c.name) && !seen.has(c.id)) {
        seen.set(c.id, c);
      }
    }
    return Array.from(seen.values());
  }, [liveCategories, vodCategories, seriesCategories]);

  return (
    <div className="flex-1 flex flex-col min-h-0 kids-universe-bg overflow-hidden">
      {/* DEDICATED VISTUNO KIDS HEADER (Feels like its own Kids App!) */}
      <header className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#0d1428]/90 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 pt-safe">
        <div className="flex items-center gap-3">
          <VistunoLogo size="sm" kidsMode={true} />
          {kidsLocked && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[11px] font-bold">
              <ShieldCheck size={15} weight="fill" />
              Ambiente Seguro Travado
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openParentConfig}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition cursor-pointer"
            title="Escolher categorias extras para o Infantil"
          >
            <SlidersHorizontal size={15} weight="duotone" className="text-[#25DCC3]" />
            <span className="hidden sm:inline">Categorias</span>
          </button>

          <button
            type="button"
            onClick={openLockAction}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition active:scale-95 cursor-pointer ${
              kidsLocked
                ? 'bg-amber-400 text-slate-950 shadow-lg'
                : 'bg-gradient-to-r from-[#25DCC3] to-[#477CF5] text-[#08131d] shadow-lg'
            }`}
          >
            {kidsLocked ? <LockKeyOpen size={15} weight="fill" /> : <LockKey size={15} weight="fill" />}
            <span>{kidsLocked ? 'Área dos Pais (Sair)' : 'Travar Infantil (PIN)'}</span>
          </button>
        </div>
      </header>

      {/* KIDS NAVIGATION PILLS & SAFE SEARCH */}
      <div className="shrink-0 px-4 sm:px-6 py-3 border-b border-white/[0.07] bg-black/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: 'Tudo', icon: Sparkle, count: totalKidsItems },
              { id: 'movies', label: 'Desenhos & Filmes', icon: FilmSlate, count: groupedKidsMovies.length },
              { id: 'series', label: 'Séries Kids', icon: MonitorPlay, count: filteredKidsSeries.length },
              { id: 'live', label: 'Canais Infantis', icon: Television, count: groupedKidsChannels.length },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold transition active:scale-95 cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#25DCC3] to-[#477CF5] text-[#08131d] shadow-lg'
                    : 'bg-white/10 text-slate-200 hover:bg-white/15'
                }`}
              >
                <Icon size={15} weight={active ? 'fill' : 'duotone'} />
                <span>{item.label}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${active ? 'bg-black/20' : 'bg-white/10'}`}>
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <MagnifyingGlass size={16} weight="duotone" className="text-[#25DCC3] absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar desenho ou canal..."
            className="w-full pl-9 pr-3 py-2 rounded-full bg-white/10 border border-white/15 text-base sm:text-xs text-white placeholder-slate-300"
          />
        </div>
      </div>

      {/* KIDS CATALOG BODY */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-7 pb-10">
        {totalKidsItems === 0 ? (
          <div className="py-16 text-center max-w-md mx-auto">
            <div className="w-16 h-16 rounded-3xl bg-white/10 border border-white/15 flex items-center justify-center mx-auto mb-4">
              <Smiley size={34} weight="duotone" className="text-[#25DCC3]" />
            </div>
            <h3 className="font-display text-lg font-extrabold text-white">
              Nenhum conteúdo infantil filtrado ainda
            </h3>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              O filtro automático busca categorias como Infantil, Animação, Kids, Disney e Desenhos. Se a sua lista usa outros nomes de categoria, toque em <strong>Categorias</strong> acima para liberá-las aqui!
            </p>
            <button
              type="button"
              onClick={openParentConfig}
              className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl accent-bg accent-shadow text-xs font-extrabold uppercase cursor-pointer"
            >
              <SlidersHorizontal size={16} weight="bold" />
              Selecionar Categorias Infantis
            </button>
          </div>
        ) : (
          <>
            {/* KIDS LIVE CHANNELS */}
            {(tab === 'all' || tab === 'live') && groupedKidsChannels.length > 0 && (
              <section>
                <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-white mb-3 flex items-center gap-2">
                  <Television size={18} weight="duotone" className="text-[#25DCC3]" />
                  Canais Infantis ao Vivo ({groupedKidsChannels.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {groupedKidsChannels.slice(0, 32).map((g) => (
                    <button
                      key={g.groupKey}
                      type="button"
                      onClick={() => onPlayChannel(g.variants[0].channel)}
                      className="flex items-center gap-3 p-3.5 rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 hover:border-[#25DCC3] text-left transition active:scale-95 cursor-pointer"
                    >
                      <div className="w-12 h-10 rounded-xl bg-black/40 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                        {g.logo ? (
                          <img src={g.logo} alt={g.cleanName} className="w-full h-full object-contain p-1" />
                        ) : (
                          <Television size={20} weight="duotone" className="text-[#25DCC3]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-white truncate">{g.cleanName}</p>
                        <p className="text-[10px] text-[#25DCC3] truncate mt-0.5">
                          {g.variants.length > 1 ? `${g.variants.length} sinais` : g.categoryName}
                        </p>
                      </div>
                      <span className="w-8 h-8 rounded-full accent-bg flex items-center justify-center shrink-0">
                        <Play size={14} weight="fill" className="ml-0.5" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* KIDS MOVIES & CARTOONS */}
            {(tab === 'all' || tab === 'movies') && groupedKidsMovies.length > 0 && (
              <section>
                <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-white mb-3 flex items-center gap-2">
                  <FilmSlate size={18} weight="duotone" className="text-[#25DCC3]" />
                  Filmes & Desenhos ({groupedKidsMovies.length})
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
                  {groupedKidsMovies.slice(0, 48).map((g) => (
                    <button
                      key={g.groupKey}
                      type="button"
                      onClick={() => onPlayMovie(g.variants[0].item, g.variants[0].label)}
                      className="poster-card rounded-3xl overflow-hidden text-left cursor-pointer group flex flex-col"
                    >
                      <div className="relative aspect-[2/3] w-full bg-[#18223d] overflow-hidden">
                        {g.poster ? (
                          <img
                            src={g.poster}
                            alt={g.cleanTitle}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#25DCC3]">
                            <Sparkle size={32} weight="duotone" className="opacity-50" />
                          </div>
                        )}
                        {g.rating && parseFloat(g.rating) > 0 && (
                          <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-black/75 text-amber-400 text-[10px] font-bold">
                            <Star size={11} weight="fill" />
                            {parseFloat(g.rating).toFixed(1)}
                          </span>
                        )}
                      </div>
                      <div className="p-2.5">
                        <p className="text-xs font-extrabold text-white line-clamp-2">{g.cleanTitle}</p>
                        <p className="text-[10px] text-[#8996A8] mt-0.5 truncate">{g.year || g.categoryName}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* KIDS SERIES */}
            {(tab === 'all' || tab === 'series') && filteredKidsSeries.length > 0 && (
              <section>
                <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-white mb-3 flex items-center gap-2">
                  <MonitorPlay size={18} weight="duotone" className="text-[#25DCC3]" />
                  Séries Infantis ({filteredKidsSeries.length})
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
                  {filteredKidsSeries.slice(0, 36).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        if (!kidsLocked) onOpenSeriesItem(s);
                      }}
                      className="poster-card rounded-3xl overflow-hidden text-left cursor-pointer group flex flex-col"
                    >
                      <div className="relative aspect-[2/3] w-full bg-[#18223d] overflow-hidden">
                        {s.poster ? (
                          <img src={s.poster} alt={s.name} loading="lazy" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#25DCC3]">
                            <MonitorPlay size={32} weight="duotone" className="opacity-50" />
                          </div>
                        )}
                      </div>
                      <div className="p-2.5">
                        <p className="text-xs font-extrabold text-white line-clamp-2">{s.name}</p>
                        <p className="text-[10px] text-[#8996A8] mt-0.5 truncate">{s.year || s.categoryName}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* PARENTAL PIN KEYPAD MODAL */}
      {pinModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPinModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm glass-surface rounded-3xl p-6 shadow-2xl text-center"
          >
            <div className="w-12 h-12 rounded-2xl accent-soft-bg accent-text flex items-center justify-center mx-auto mb-3">
              <LockKey size={26} weight="duotone" />
            </div>
            <h3 className="font-display text-lg font-extrabold text-white">
              {pinModal === 'setup_and_lock'
                ? 'Criar PIN Parental (4 dígitos)'
                : pinModal === 'unlock_exit'
                  ? 'Digite o PIN para sair'
                  : 'PIN dos Pais'}
            </h3>
            <p className="text-xs text-[#8996A8] mt-1">
              {pinModal === 'setup_and_lock'
                ? 'Este código será exigido sempre que alguém tentar sair do VISTUNO KIDS.'
                : 'Acesso protegido pelo Controle Parental.'}
            </p>

            {/* 4 PIN Dots */}
            <div className="flex items-center justify-center gap-3 my-5">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-extrabold transition ${
                    pinInput.length > idx
                      ? 'accent-border accent-soft-bg text-white'
                      : 'border-white/15 bg-black/30 text-slate-600'
                  }`}
                >
                  {pinInput.length > idx ? '●' : ''}
                </div>
              ))}
            </div>

            {pinError && <p className="text-xs text-rose-400 font-semibold mb-3">{pinError}</p>}

            {/* Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2.5 max-w-[240px] mx-auto">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => appendDigit(d)}
                  className="h-12 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 text-base font-extrabold text-white transition cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPinModal(null)}
                className="h-12 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-400 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => appendDigit('0')}
                className="h-12 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 text-base font-extrabold text-white transition cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPinInput((p) => p.slice(0, -1))}
                className="h-12 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Apagar
              </button>
            </div>

            <button
              type="button"
              onClick={handlePinConfirm}
              className="mt-5 w-full py-3 rounded-xl accent-bg accent-shadow text-sm font-extrabold uppercase cursor-pointer"
            >
              {pinModal === 'setup_and_lock' ? 'Salvar PIN e Travar Infantil' : 'Confirmar PIN'}
            </button>
          </div>
        </div>
      )}

      {/* PARENT CATEGORY PICKER MODAL */}
      {showCatPicker && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setShowCatPicker(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[85vh] glass-surface rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col pb-safe sm:pb-0"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-extrabold text-white">Categorias liberadas no Infantil</h3>
                <p className="text-[11px] text-[#8996A8]">
                  Categorias infantis já entram automaticamente. Marque extras se desejar:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCatPicker(false)}
                className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                <X size={18} weight="bold" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {safeSelectableCategories.map((cat) => {
                const checked = extraSet.has(cat.id);
                return (
                  <label
                    key={cat.id}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border cursor-pointer transition ${
                      checked ? 'accent-soft-bg accent-border' : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="text-xs font-semibold text-white truncate pr-2">{cat.name}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleExtraCategory(cat.id)}
                      className="w-4 h-4 cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
