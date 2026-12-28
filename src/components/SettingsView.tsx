import React, { useMemo, useState } from 'react';
import {
  ArrowClockwise,
  ArrowLeft,
  Check,
  FilmSlate,
  HardDrives,
  House,
  Key,
  LockOpen,
  LockSimple,
  MonitorPlay,
  Palette,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Smiley,
  Television,
  Trash,
  User,
  X,
} from '@phosphor-icons/react';
import {
  DEFAULT_USER_PREFERENCES,
  SKELETON_THEMES,
  type AccentId,
  type CategoryItem,
  type MetadataSettings,
  type ParentalConfig,
  type PlaylistSource,
  type UserPreferences,
} from '../types/media';
import { clearMetadataCache, getMetadataCacheCount, testUserTmdbKey } from '../services/metadataEnricher';

interface SettingsViewProps {
  playlists: PlaylistSource[];
  activePlaylistId: string | null;
  syncingId: string | null;
  accent: AccentId;
  groupDuplicates: boolean;
  profileName: string;
  hasParentalPin: boolean;
  parentalConfig: ParentalConfig;
  parentalUnlocked: boolean;
  hiddenByParentalCount: number;
  liveCategories: CategoryItem[];
  vodCategories: CategoryItem[];
  seriesCategories: CategoryItem[];
  userPrefs: UserPreferences;
  metadataSettings: MetadataSettings;
  onUpdateUserPrefs: (next: UserPreferences) => void;
  onUpdateMetadataSettings: (patch: Partial<MetadataSettings>) => void;
  onUpdateParentalConfig: (patch: Partial<ParentalConfig>) => void;
  onSetupOrChangePin: () => void;
  onClearParentalPin: () => void;
  onToggleParentalSessionLock: () => void;
  onChangeProfileName: (name: string) => void;
  onOpenKidsMode: () => void;
  onChangeAccent: (accent: AccentId) => void;
  onToggleGroupDuplicates: () => void;
  onSelectPlaylist: (id: string) => void;
  onRefreshPlaylist: (pl: PlaylistSource) => void;
  onDeletePlaylist: (id: string) => void;
  onOpenAddModal: () => void;
  onBack?: () => void;
}

type SettingsTab = 'parental' | 'views' | 'playlists' | 'appearance';

export const SettingsView: React.FC<SettingsViewProps> = ({
  playlists,
  activePlaylistId,
  syncingId,
  accent,
  groupDuplicates,
  profileName,
  hasParentalPin,
  parentalConfig,
  parentalUnlocked,
  hiddenByParentalCount,
  liveCategories,
  vodCategories,
  seriesCategories,
  userPrefs,
  metadataSettings,
  onUpdateUserPrefs,
  onUpdateMetadataSettings,
  onUpdateParentalConfig,
  onSetupOrChangePin,
  onClearParentalPin,
  onToggleParentalSessionLock,
  onChangeProfileName,
  onOpenKidsMode,
  onChangeAccent,
  onToggleGroupDuplicates,
  onSelectPlaylist,
  onRefreshPlaylist,
  onDeletePlaylist,
  onOpenAddModal,
  onBack,
}) => {
  const [tab, setTab] = useState<SettingsTab>('parental');
  const [catScope, setCatScope] = useState<'live' | 'vod' | 'series'>('live');
  const [catFilter, setCatFilter] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [cacheCount, setCacheCount] = useState(() => getMetadataCacheCount());
  const [confirmReset, setConfirmReset] = useState(false);
  const [tmdbTesting, setTmdbTesting] = useState(false);
  const [tmdbStatus, setTmdbStatus] = useState<{ ok: boolean; message: string } | null>(null);

  const scopedCategories = useMemo(() => {
    const raw =
      catScope === 'live' ? liveCategories : catScope === 'vod' ? vodCategories : seriesCategories;
    if (!catFilter.trim()) return raw;
    const q = catFilter.toLowerCase();
    return raw.filter((c) => c.name.toLowerCase().includes(q));
  }, [catScope, liveCategories, vodCategories, seriesCategories, catFilter]);

  const toggleBlockedCategory = (catId: string) => {
    const exists = parentalConfig.blockedCategoryIds.includes(catId);
    const next = exists
      ? parentalConfig.blockedCategoryIds.filter((id) => id !== catId)
      : [...parentalConfig.blockedCategoryIds, catId];
    onUpdateParentalConfig({ blockedCategoryIds: next });
  };

  const addBlockedKeyword = () => {
    const clean = keywordInput.trim();
    if (!clean) return;
    if (parentalConfig.blockedKeywords.includes(clean)) {
      setKeywordInput('');
      return;
    }
    onUpdateParentalConfig({ blockedKeywords: [...parentalConfig.blockedKeywords, clean] });
    setKeywordInput('');
  };

  const removeBlockedKeyword = (kw: string) => {
    onUpdateParentalConfig({
      blockedKeywords: parentalConfig.blockedKeywords.filter((k) => k !== kw),
    });
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'parental', label: 'Controle Parental', icon: <ShieldCheck size={16} weight="regular" /> },
    { id: 'views', label: 'Preferências por Aba', icon: <SlidersHorizontal size={16} weight="regular" /> },
    { id: 'playlists', label: 'Minhas Playlists', icon: <HardDrives size={16} weight="regular" /> },
    { id: 'appearance', label: 'Perfil e Aparência', icon: <Palette size={16} weight="regular" /> },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-[#080D16] px-4 sm:px-8 lg:px-12 py-6">
      <div className="max-w-5xl mx-auto space-y-6 pb-12">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="hidden md:inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-[#101827] hover:bg-[#172235] border border-white/10 text-[#F4F7FB] cursor-pointer shrink-0"
                title="Voltar"
              >
                <ArrowLeft size={16} weight="bold" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F4F7FB]">Configurações</h1>
              <p className="text-[13px] text-[#8996A8] mt-0.5">
                Controle parental global, preferências de exibição em cada aba e gestão de listas.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-xs font-bold cursor-pointer"
          >
            <Plus size={15} weight="bold" />
            Nova Lista
          </button>
        </div>

        {/* Clean Tab Bar */}
        <div className="flex items-center gap-2 border-b border-white/10 overflow-x-auto no-scrollbar">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative shrink-0 inline-flex items-center gap-2 px-3.5 pb-3 pt-1 text-[13px] font-semibold transition cursor-pointer ${
                  active ? 'text-[#F4F7FB]' : 'text-[#8996A8] hover:text-[#F4F7FB]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {active && <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#25DCC3]" />}
              </button>
            );
          })}
        </div>

        {/* TAB 1: GLOBAL PARENTAL CONTROL */}
        {tab === 'parental' && (
          <div className="space-y-5">
            {/* Master PIN & Status Card */}
            <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F4F7FB] flex items-center gap-2">
                    <LockSimple size={18} weight="fill" className="text-[#25DCC3]" />
                    Controle Parental Global (App Inteiro)
                  </h2>
                  <p className="text-[13px] text-[#8996A8] mt-1">
                    Protege TV ao Vivo, Filmes, Séries, Busca, Início, Configurações e o Modo Infantil com um único PIN de 4 dígitos.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-[8px] bg-[#172235] border border-white/10 cursor-pointer shrink-0">
                  <span className="text-xs font-semibold text-[#F4F7FB]">
                    {parentalConfig.enabled ? 'Ativado' : 'Desativado'}
                  </span>
                  <input
                    type="checkbox"
                    checked={parentalConfig.enabled}
                    onChange={(e) => onUpdateParentalConfig({ enabled: e.target.checked })}
                    className="w-4 h-4 accent-[#25DCC3] cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={onSetupOrChangePin}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-xs font-bold cursor-pointer"
                >
                  <Key size={15} weight="bold" />
                  {hasParentalPin ? 'Alterar PIN de 4 dígitos' : 'Criar PIN Mestre (4 dígitos)'}
                </button>

                {hasParentalPin && (
                  <>
                    <button
                      type="button"
                      onClick={onToggleParentalSessionLock}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[8px] bg-[#172235] border border-white/10 text-xs font-semibold text-[#F4F7FB] cursor-pointer"
                    >
                      {parentalUnlocked ? (
                        <>
                          <LockSimple size={14} weight="fill" className="text-[#25DCC3]" />
                          Trancar sessão agora
                        </>
                      ) : (
                        <>
                          <LockOpen size={14} weight="regular" />
                          Desbloquear sessão temporariamente
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={onClearParentalPin}
                      className="px-3.5 py-2 rounded-[8px] bg-transparent hover:bg-[#E5484D]/15 border border-white/10 text-xs font-medium text-[#E5484D] cursor-pointer"
                    >
                      Remover PIN
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={onOpenKidsMode}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-[#172235] border border-white/10 text-xs font-semibold text-[#F4F7FB] cursor-pointer ml-auto"
                >
                  <Smiley size={15} weight="fill" className="text-[#25DCC3]" />
                  Abrir VISTUNO KIDS
                </button>
              </div>

              {hiddenByParentalCount > 0 && (
                <p className="text-xs text-[#25DCC3] tabular-nums">
                  {hiddenByParentalCount} itens restritos estão ocultos no catálogo neste momento.
                </p>
              )}
            </section>

            {/* Rules & Behavior */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-[#F4F7FB]">Filtros Automáticos</h3>

                <label className="flex items-start justify-between gap-3 p-3 rounded-[8px] bg-[#172235] border border-white/10 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#F4F7FB]">Bloquear conteúdo Adulto (+18 / XXX)</p>
                    <p className="text-[11px] text-[#8996A8] mt-0.5">
                      Detecta automaticamente categorias e títulos adultos em TV ao Vivo, Filmes, Séries e Busca.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={parentalConfig.blockAdult}
                    onChange={(e) => onUpdateParentalConfig({ blockAdult: e.target.checked })}
                    className="mt-0.5 w-4 h-4 accent-[#25DCC3] shrink-0"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3 rounded-[8px] bg-[#172235] border border-white/10 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#F4F7FB]">Bloquear Terror / Horror</p>
                    <p className="text-[11px] text-[#8996A8] mt-0.5">
                      Restringe automaticamente categorias e filmes marcados como Terror ou Horror.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={parentalConfig.blockHorror}
                    onChange={(e) => onUpdateParentalConfig({ blockHorror: e.target.checked })}
                    className="mt-0.5 w-4 h-4 accent-[#25DCC3] shrink-0"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3 rounded-[8px] bg-[#172235] border border-white/10 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#F4F7FB]">Proteger Configurações e Listas com PIN</p>
                    <p className="text-[11px] text-[#8996A8] mt-0.5">
                      Exige o PIN mestre para abrir esta tela ou alterar playlists quando o PIN estiver configurado.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={parentalConfig.protectSettings}
                    onChange={(e) => onUpdateParentalConfig({ protectSettings: e.target.checked })}
                    className="mt-0.5 w-4 h-4 accent-[#25DCC3] shrink-0"
                  />
                </label>
              </section>

              <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#F4F7FB]">Comportamento do Bloqueio</h3>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateParentalConfig({ mode: 'pin' })}
                      className={`p-3 rounded-[8px] border text-left cursor-pointer transition ${
                        parentalConfig.mode === 'pin'
                          ? 'bg-[#172235] border-[#25DCC3]'
                          : 'bg-[#080D16] border-white/10'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#F4F7FB]">Exigir PIN ao abrir</p>
                      <p className="text-[11px] text-[#8996A8] mt-0.5">Mostra cadeado e pede PIN de 4 dígitos.</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateParentalConfig({ mode: 'hide' })}
                      className={`p-3 rounded-[8px] border text-left cursor-pointer transition ${
                        parentalConfig.mode === 'hide'
                          ? 'bg-[#172235] border-[#25DCC3]'
                          : 'bg-[#080D16] border-white/10'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#F4F7FB]">Ocultar completamente</p>
                      <p className="text-[11px] text-[#8996A8] mt-0.5">Remove da listagem até desbloquear a sessão.</p>
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-sm font-semibold text-[#F4F7FB]">Palavras-chave bloqueadas extras</h3>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={keywordInput}
                      onChange={(e) => setKeywordInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && addBlockedKeyword()}
                      placeholder="Ex.: UFC, novela, aposta..."
                      className="flex-1 px-3 py-2 rounded-[8px] bg-[#080D16] border border-white/10 text-xs text-[#F4F7FB] placeholder-[#8996A8]"
                    />
                    <button
                      type="button"
                      onClick={addBlockedKeyword}
                      className="px-3.5 py-2 rounded-[8px] bg-[#172235] hover:bg-[#1e2d45] border border-white/10 text-xs font-semibold text-[#F4F7FB] cursor-pointer"
                    >
                      Adicionar
                    </button>
                  </div>
                  {parentalConfig.blockedKeywords.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {parentalConfig.blockedKeywords.map((kw) => (
                        <span
                          key={kw}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#172235] border border-white/10 text-xs text-[#F4F7FB]"
                        >
                          {kw}
                          <button
                            type="button"
                            onClick={() => removeBlockedKeyword(kw)}
                            className="text-[#8996A8] hover:text-[#E5484D] cursor-pointer"
                          >
                            <X size={12} weight="bold" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Category-Level Lock Picker */}
            <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#F4F7FB]">
                    Bloquear Categorias Específicas ({parentalConfig.blockedCategoryIds.length} marcadas)
                  </h3>
                  <p className="text-[12px] text-[#8996A8]">
                    Escolha manualmente quaisquer pastas da sua playlist para travar com o PIN mestre.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {[
                    { id: 'live' as const, label: `TV (${liveCategories.length})` },
                    { id: 'vod' as const, label: `Filmes (${vodCategories.length})` },
                    { id: 'series' as const, label: `Séries (${seriesCategories.length})` },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setCatScope(s.id)}
                      className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer ${
                        catScope === s.id
                          ? 'bg-[#25DCC3] text-[#080D16] font-bold'
                          : 'bg-[#172235] text-[#8996A8] hover:text-[#F4F7FB]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                placeholder="Filtrar categoria..."
                className="w-full sm:max-w-xs px-3 py-2 rounded-[8px] bg-[#080D16] border border-white/10 text-xs text-[#F4F7FB] placeholder-[#8996A8]"
              />

              <div className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pr-1">
                {scopedCategories.map((cat) => {
                  const locked = parentalConfig.blockedCategoryIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleBlockedCategory(cat.id)}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] border text-left text-xs cursor-pointer transition ${
                        locked
                          ? 'bg-[#E5484D]/15 border-[#E5484D]/60 text-[#F4F7FB]'
                          : 'bg-[#080D16] border-white/10 text-[#8996A8] hover:text-[#F4F7FB]'
                      }`}
                    >
                      <span className="truncate">{cat.name}</span>
                      {locked ? (
                        <LockSimple size={14} weight="fill" className="text-[#E5484D] shrink-0" />
                      ) : (
                        <span className="text-[10px] tabular-nums opacity-60 shrink-0">{cat.count}</span>
                      )}
                    </button>
                  );
                })}
                {scopedCategories.length === 0 && (
                  <p className="text-xs text-[#8996A8] col-span-full py-4">Nenhuma categoria encontrada.</p>
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: PER-VIEW PREFERENCES (HOME, MOVIES, SERIES, LIVE TV) */}
        {tab === 'views' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Home Preferences (Full-Bleed Fixed + Carousel Interval & Hero Source live here!) */}
            <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-[#F4F7FB] flex items-center gap-2">
                <House size={17} weight="fill" className="text-[#25DCC3]" />
                Página Inicial (Destaque Full-Bleed)
              </h2>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8996A8]">Rotação do carrossel</span>
                  <select
                    value={userPrefs.home.carouselIntervalSec}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        home: {
                          ...userPrefs.home,
                          carouselIntervalSec: Number(e.target.value) as UserPreferences['home']['carouselIntervalSec'],
                        },
                      })
                    }
                    className="px-3 py-1.5 rounded-[8px] bg-[#172235] border border-white/10 text-[#F4F7FB]"
                  >
                    <option value={0}>Manual (Pausado)</option>
                    <option value={5}>5 segundos</option>
                    <option value={7}>7 segundos</option>
                    <option value={12}>12 segundos (Padrão)</option>
                    <option value={18}>18 segundos</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8996A8]">Conteúdo no destaque do topo</span>
                  <select
                    value={userPrefs.home.heroSource}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        home: { ...userPrefs.home, heroSource: e.target.value as UserPreferences['home']['heroSource'] },
                      })
                    }
                    className="px-3 py-1.5 rounded-[8px] bg-[#172235] border border-white/10 text-[#F4F7FB]"
                  >
                    <option value="all">Filmes e Séries</option>
                    <option value="movies">Apenas Filmes</option>
                    <option value="series">Apenas Séries</option>
                    <option value="recent">Recém adicionados</option>
                  </select>
                </div>

                <p className="text-[11px] text-[#8996A8] pt-2 border-t border-white/10 leading-relaxed">
                  Para escolher quais seções aparecem e mudar a ordem dos trilhos na Home, use o botão <strong className="text-[#F4F7FB]">Seções</strong> no topo da página inicial.
                </p>
              </div>
            </section>

            {/* Legal Metadata Enrichment (Source-First + Open TVMaze + Optional Personal TMDB Key for Home Hero) */}
            <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5 space-y-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#F4F7FB]">
                    Arte &amp; Metadados em Alta Qualidade (Carrossel da Home)
                  </h2>
                  <p className="text-[12px] text-[#8996A8] mt-0.5">
                    O VISTUNO atua exclusivamente como reprodutor: o enriquecimento busca banners 16:9 em Full HD e sinopses apenas para os 7 destaques da Home e detalhes de títulos já presentes na sua lista.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    clearMetadataCache();
                    setCacheCount(0);
                    setTmdbStatus(null);
                  }}
                  className="px-3 py-1.5 rounded-[8px] bg-[#172235] hover:bg-[#1e2d45] border border-white/10 text-xs font-medium text-[#F4F7FB] cursor-pointer tabular-nums"
                >
                  Limpar cache ({cacheCount})
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <label className="flex items-start justify-between gap-3 p-3.5 rounded-[8px] bg-[#172235] border border-white/10 cursor-pointer">
                  <div>
                    <p className="font-semibold text-[#F4F7FB]">
                      Camada 1 — Própria fonte (Filmes e Séries)
                    </p>
                    <p className="text-[11px] text-[#8996A8] mt-1 leading-relaxed">
                      Consulta <code className="text-[#F4F7FB]">get_vod_info</code> e <code className="text-[#F4F7FB]">get_series_info</code> direto na sua lista para puxar sinopse, backdrop 16:9 em alta resolução, elenco e duração com cache de 14 dias.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={metadataSettings.enableSourceDetails}
                    onChange={(e) => onUpdateMetadataSettings({ enableSourceDetails: e.target.checked })}
                    className="mt-0.5 w-4 h-4 accent-[#25DCC3] shrink-0"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3.5 rounded-[8px] bg-[#172235] border border-white/10 cursor-pointer">
                  <div>
                    <p className="font-semibold text-[#F4F7FB]">
                      Camada 2 — Artes 16:9 abertas para Séries (TVMaze)
                    </p>
                    <p className="text-[11px] text-[#8996A8] mt-1 leading-relaxed">
                      Gratuito e sem chave (licença CC BY-SA 4.0 com crédito na tela). Busca fundos panorâmicos 1920×1080 apenas para séries do carrossel da Home quando a lista não fornece backdrop horizontal.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={metadataSettings.enableOpenHeroArtwork}
                    onChange={(e) => onUpdateMetadataSettings({ enableOpenHeroArtwork: e.target.checked })}
                    className="mt-0.5 w-4 h-4 accent-[#25DCC3] shrink-0"
                  />
                </label>

                <div className="p-3.5 rounded-[8px] bg-[#172235] border border-white/10 space-y-2.5 md:col-span-2">
                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <p className="font-semibold text-[#F4F7FB]">
                        Camada 3 (Opcional) — Artes 16:9 Cinema na Home via TMDB (Chave Pessoal)
                      </p>
                      <p className="text-[11px] text-[#8996A8] mt-0.5 leading-relaxed">
                        Desbloqueia banners promocionais 16:9 limpos (sem texto, Full HD) e sinopses oficiais em PT-BR para <strong className="text-[#F4F7FB]">Filmes e Séries</strong> no carrossel da Home. Usa sua própria chave gratuita de validação (uso comercial futuro exige licença TMDB). Só associa correspondências com confiança ≥ 78%.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={metadataSettings.enableExternalProvider}
                      onChange={(e) => {
                        setTmdbStatus(null);
                        onUpdateMetadataSettings({ enableExternalProvider: e.target.checked });
                      }}
                      className="mt-0.5 w-4 h-4 accent-[#25DCC3] shrink-0"
                    />
                  </label>

                  {metadataSettings.enableExternalProvider && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="password"
                          value={metadataSettings.tmdbApiKey}
                          onChange={(e) => {
                            setTmdbStatus(null);
                            onUpdateMetadataSettings({ tmdbApiKey: e.target.value });
                          }}
                          placeholder="Cole sua TMDB API Key (v3) ou Read Access Token (v4)"
                          className="flex-1 px-3 py-2 rounded-[8px] bg-[#080D16] border border-white/10 text-xs text-[#F4F7FB] placeholder-[#8996A8]"
                        />
                        <button
                          type="button"
                          disabled={tmdbTesting}
                          onClick={async () => {
                            setTmdbTesting(true);
                            const res = await testUserTmdbKey(metadataSettings.tmdbApiKey);
                            setTmdbStatus(res);
                            setTmdbTesting(false);
                          }}
                          className="px-4 py-2 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {tmdbTesting ? 'Testando...' : 'Testar chave'}
                        </button>
                      </div>

                      {tmdbStatus && (
                        <p className={`text-[11px] font-medium ${tmdbStatus.ok ? 'text-[#25DCC3]' : 'text-[#E5484D]'}`}>
                          {tmdbStatus.message}
                        </p>
                      )}

                      <p className="text-[11px] text-[#8996A8] leading-relaxed">
                        Como obter em 1 minuto para teste: crie conta gratuita em{' '}
                        <a
                          href="https://www.themoviedb.org/settings/api"
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#25DCC3] underline"
                        >
                          themoviedb.org/settings/api
                        </a>{' '}
                        → solicite acesso Developer → copie a <em>API Key</em> ou <em>Read Access Token</em> e cole acima.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Live TV Preferences */}
            <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-[#F4F7FB] flex items-center gap-2">
                <Television size={17} weight="fill" className="text-[#25DCC3]" />
                TV ao Vivo
              </h2>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8996A8]">Layout padrão</span>
                  <select
                    value={userPrefs.live.viewMode}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        live: { ...userPrefs.live, viewMode: e.target.value as UserPreferences['live']['viewMode'] },
                      })
                    }
                    className="px-3 py-1.5 rounded-[8px] bg-[#172235] border border-white/10 text-[#F4F7FB]"
                  >
                    <option value="epg">Guia EPG + Preview</option>
                    <option value="compact">Lista Compacta</option>
                    <option value="grid">Grade de Canais</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8996A8]">Qualidade preferida do sinal</span>
                  <select
                    value={userPrefs.live.preferredQuality}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        live: {
                          ...userPrefs.live,
                          preferredQuality: e.target.value as UserPreferences['live']['preferredQuality'],
                        },
                      })
                    }
                    className="px-3 py-1.5 rounded-[8px] bg-[#172235] border border-white/10 text-[#F4F7FB]"
                  >
                    <option value="auto">Automático (melhor)</option>
                    <option value="4k">4K</option>
                    <option value="fhd">FHD</option>
                    <option value="hd">HD</option>
                    <option value="sd">SD (mais leve)</option>
                  </select>
                </div>

                <label className="flex items-center justify-between pt-2 border-t border-white/10 text-[#F4F7FB] cursor-pointer">
                  <span>Agrupar sinais repetidos (4K / FHD / HD / SD)</span>
                  <input
                    type="checkbox"
                    checked={groupDuplicates}
                    onChange={onToggleGroupDuplicates}
                    className="w-4 h-4 accent-[#25DCC3]"
                  />
                </label>

                <label className="flex items-center justify-between text-[#F4F7FB] cursor-pointer">
                  <span>Exibir número dos canais</span>
                  <input
                    type="checkbox"
                    checked={userPrefs.live.showChannelNumbers}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        live: { ...userPrefs.live, showChannelNumbers: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#25DCC3]"
                  />
                </label>

                <label className="flex items-center justify-between text-[#F4F7FB] cursor-pointer">
                  <span>Exibir barra de progresso do EPG</span>
                  <input
                    type="checkbox"
                    checked={userPrefs.live.showEpgProgress}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        live: { ...userPrefs.live, showEpgProgress: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#25DCC3]"
                  />
                </label>

                <label className="flex items-center justify-between text-[#F4F7FB] cursor-pointer">
                  <span>Auto-reproduzir preview ao abrir TV</span>
                  <input
                    type="checkbox"
                    checked={userPrefs.live.autoPlayLastChannel}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        live: { ...userPrefs.live, autoPlayLastChannel: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#25DCC3]"
                  />
                </label>
              </div>
            </section>

            {/* Movies Preferences */}
            <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-[#F4F7FB] flex items-center gap-2">
                <FilmSlate size={17} weight="fill" className="text-[#25DCC3]" />
                Catálogo de Filmes
              </h2>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8996A8]">Visualização (Desktop/TV)</span>
                  <select
                    value={userPrefs.movies.viewMode}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        movies: { ...userPrefs.movies, viewMode: e.target.value as 'grid' | 'list' },
                      })
                    }
                    className="px-3 py-1.5 rounded-[8px] bg-[#172235] border border-white/10 text-[#F4F7FB]"
                  >
                    <option value="grid">Grade de Pôsteres</option>
                    <option value="list">Lista Detalhada</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8996A8]">Ordenação padrão</span>
                  <select
                    value={userPrefs.movies.defaultSort}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        movies: {
                          ...userPrefs.movies,
                          defaultSort: e.target.value as UserPreferences['movies']['defaultSort'],
                        },
                      })
                    }
                    className="px-3 py-1.5 rounded-[8px] bg-[#172235] border border-white/10 text-[#F4F7FB]"
                  >
                    <option value="default">Original da lista</option>
                    <option value="recent">Recém adicionados</option>
                    <option value="az">A → Z</option>
                    <option value="rating">Melhor nota</option>
                    <option value="year">Ano (mais novos)</option>
                  </select>
                </div>

                <p className="text-[11px] text-[#8996A8] pt-2 border-t border-white/10">
                  Densidade automática (compacta no celular e padrão em telas 16:9), com selos de versões e notas sempre visíveis.
                </p>
              </div>
            </section>

            {/* Series Preferences */}
            <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-[#F4F7FB] flex items-center gap-2">
                <MonitorPlay size={17} weight="fill" className="text-[#25DCC3]" />
                Catálogo de Séries
              </h2>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8996A8]">Visualização (Desktop/TV)</span>
                  <select
                    value={userPrefs.series.viewMode}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        series: { ...userPrefs.series, viewMode: e.target.value as 'grid' | 'list' },
                      })
                    }
                    className="px-3 py-1.5 rounded-[8px] bg-[#172235] border border-white/10 text-[#F4F7FB]"
                  >
                    <option value="grid">Grade de Pôsteres</option>
                    <option value="list">Lista Detalhada</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8996A8]">Ordenação padrão</span>
                  <select
                    value={userPrefs.series.defaultSort}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        series: {
                          ...userPrefs.series,
                          defaultSort: e.target.value as UserPreferences['series']['defaultSort'],
                        },
                      })
                    }
                    className="px-3 py-1.5 rounded-[8px] bg-[#172235] border border-white/10 text-[#F4F7FB]"
                  >
                    <option value="default">Original da lista</option>
                    <option value="az">A → Z</option>
                    <option value="rating">Melhor nota</option>
                    <option value="year">Ano</option>
                  </select>
                </div>

                <label className="flex items-center justify-between pt-2 border-t border-white/10 text-[#F4F7FB] cursor-pointer">
                  <span>Auto-play próximo episódio</span>
                  <input
                    type="checkbox"
                    checked={userPrefs.series.autoPlayNextEpisode}
                    onChange={(e) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        series: { ...userPrefs.series, autoPlayNextEpisode: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#25DCC3]"
                  />
                </label>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: PLAYLISTS */}
        {tab === 'playlists' && (
          <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#F4F7FB]">
                Minhas Playlists ({playlists.length})
              </h2>
            </div>

            <div className="space-y-2.5">
              {playlists.map((pl) => {
                const isActive = pl.id === activePlaylistId;
                const isSyncing = syncingId === pl.id;
                return (
                  <div
                    key={pl.id}
                    className={`p-4 rounded-[10px] border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isActive ? 'bg-[#172235] border-[#25DCC3]' : 'bg-[#080D16] border-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#F4F7FB] truncate">{pl.name}</span>
                        <span className="px-2 py-0.5 rounded-[5px] bg-white/10 text-[10px] font-semibold uppercase text-[#F4F7FB]">
                          {pl.type === 'xtream' ? 'Xtream API' : pl.type === 'm3u' ? 'M3U' : 'Demo'}
                        </span>
                        {isActive && (
                          <span className="px-2 py-0.5 rounded-[5px] bg-[#25DCC3] text-[#080D16] text-[10px] font-bold">
                            Ativa
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#8996A8] mt-1 truncate">
                        {pl.type === 'xtream'
                          ? `${pl.xtream?.serverUrl} · usuário: ${pl.xtream?.username}`
                          : pl.type === 'm3u'
                            ? pl.m3u?.url || pl.m3u?.fileName || 'Arquivo local'
                            : 'Streams públicos de demonstração'}
                      </p>
                      {pl.stats && (
                        <p className="text-[11px] text-[#8996A8] mt-1 tabular-nums">
                          {pl.stats.live} canais · {pl.stats.movies} filmes · {pl.stats.series} séries
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => onSelectPlaylist(pl.id)}
                          className="px-3.5 py-2 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-xs font-bold cursor-pointer"
                        >
                          Usar
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => onRefreshPlaylist(pl)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-[#172235] border border-white/10 text-xs font-semibold text-[#F4F7FB] disabled:opacity-50 cursor-pointer"
                      >
                        <ArrowClockwise size={14} weight="bold" className={isSyncing ? 'animate-spin' : ''} />
                        Atualizar
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePlaylist(pl.id)}
                        className="p-2 rounded-[8px] bg-[#172235] hover:bg-[#E5484D] border border-white/10 text-[#F4F7FB] transition cursor-pointer"
                        title="Remover lista"
                      >
                        <Trash size={15} weight="regular" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 4: PROFILE & APPEARANCE */}
        {tab === 'appearance' && (
          <div className="space-y-5">
            <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5">
              <h2 className="font-display text-sm font-semibold text-[#F4F7FB] flex items-center gap-2 mb-3">
                <User size={16} weight="regular" className="text-[#25DCC3]" />
                Nome do Perfil
              </h2>
              <input
                type="text"
                value={profileName}
                onChange={(e) => onChangeProfileName(e.target.value)}
                placeholder="Ex.: Eduardo"
                className="w-full sm:max-w-sm px-3.5 py-2.5 rounded-[8px] bg-[#080D16] border border-white/10 text-sm text-[#F4F7FB] placeholder-[#8996A8]"
              />
            </section>

            <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5">
              <h2 className="font-display text-sm font-semibold text-[#F4F7FB] flex items-center gap-2 mb-1">
                <Palette size={16} weight="regular" className="text-[#25DCC3]" />
                Paleta de Cores
              </h2>
              <p className="text-xs text-[#8996A8] mb-4">
                Todos os temas seguem o sistema limpo sem brilho neon.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {SKELETON_THEMES.map((theme) => {
                  const selected = theme.id === accent;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => onChangeAccent(theme.id)}
                      className={`p-3.5 rounded-[10px] border text-left transition cursor-pointer flex flex-col justify-between gap-2 ${
                        selected
                          ? 'bg-[#172235] border-[#25DCC3]'
                          : 'bg-[#080D16] border-white/10 hover:bg-[#172235]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-semibold text-[#F4F7FB]">{theme.label}</span>
                        {selected ? (
                          <Check size={15} weight="bold" className="text-[#25DCC3] shrink-0" />
                        ) : (
                          <span className="flex items-center -space-x-1">
                            {theme.swatches.map((hex, i) => (
                              <span
                                key={i}
                                className="w-3.5 h-3.5 rounded-full border border-black/50"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#8996A8] leading-snug">{theme.tagline}</span>
                    </button>
                  );
                })}
              </div>
            </section>
            <section className="rounded-[10px] bg-[#101827] border border-white/10 p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#F4F7FB]">Restaurar preferências padrão</h2>
                <p className="text-xs text-[#8996A8] mt-0.5">
                  Restaura ordem das seções, densidade das grades e opções de exibição (sem apagar playlists ou favoritos).
                </p>
              </div>
              {confirmReset ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateUserPrefs(DEFAULT_USER_PREFERENCES);
                      setConfirmReset(false);
                    }}
                    className="px-3.5 py-2 rounded-[8px] bg-[#E5484D] text-white text-xs font-bold cursor-pointer"
                  >
                    Confirmar restauração
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-2 rounded-[8px] bg-[#172235] border border-white/10 text-xs text-[#F4F7FB] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="px-4 py-2 rounded-[8px] bg-[#172235] hover:bg-[#1e2d45] border border-white/10 text-xs font-semibold text-[#F4F7FB] cursor-pointer"
                >
                  Restaurar padrões
                </button>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
