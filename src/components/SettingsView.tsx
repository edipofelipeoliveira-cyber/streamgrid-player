import React from 'react';
import {
  ArrowLeft,
  Baby,
  Check,
  Keyboard,
  Layers,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { SKELETON_THEMES, type AccentId, type PlaylistSource } from '../types/media';

interface SettingsViewProps {
  playlists: PlaylistSource[];
  activePlaylistId: string | null;
  syncingId: string | null;
  accent: AccentId;
  groupDuplicates: boolean;
  profileName: string;
  hasParentalPin: boolean;
  onChangeProfileName: (name: string) => void;
  onClearParentalPin: () => void;
  onOpenKidsMode: () => void;
  onChangeAccent: (accent: AccentId) => void;
  onToggleGroupDuplicates: () => void;
  onSelectPlaylist: (id: string) => void;
  onRefreshPlaylist: (pl: PlaylistSource) => void;
  onDeletePlaylist: (id: string) => void;
  onOpenAddModal: () => void;
  onBack?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  playlists,
  activePlaylistId,
  syncingId,
  accent,
  groupDuplicates,
  profileName,
  hasParentalPin,
  onChangeProfileName,
  onClearParentalPin,
  onOpenKidsMode,
  onChangeAccent,
  onToggleGroupDuplicates,
  onSelectPlaylist,
  onRefreshPlaylist,
  onDeletePlaylist,
  onOpenAddModal,
  onBack,
}) => {
  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-5 pb-8">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="hidden md:inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 text-white transition cursor-pointer shrink-0"
                title="Voltar"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-extrabold text-white truncate">
                Listas e Aparência
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Gerencie suas fontes (Xtream, M3U ou Demo) e troque o tema ao vivo.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl accent-bg accent-shadow text-xs font-bold active:scale-95 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Lista</span>
          </button>
        </div>

        {/* 8 Curated Themes (Guaranteed HEX/RGBA on every Android WebView) */}
        <section className="glass-surface rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h2 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Palette className="w-4 h-4 accent-text" />
              Temas de Aparência
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full accent-soft-bg accent-text text-[10px] font-bold">
              <Sparkles className="w-3 h-3" />
              8 temas
            </span>
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Cada tema transforma toda a paleta de fundo, barras, brilho e botões do app instantaneamente.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {SKELETON_THEMES.map((theme) => {
              const selected = theme.id === accent;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onChangeAccent(theme.id)}
                  className={`p-3.5 rounded-2xl border text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-2 ${
                    selected
                      ? 'accent-bg accent-shadow border-transparent'
                      : 'bg-white/[0.04] border-white/10 text-slate-100 hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-bold">{theme.label}</span>
                    {selected ? (
                      <Check className="w-4 h-4 shrink-0" />
                    ) : (
                      <span className="flex items-center -space-x-1">
                        {theme.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="w-3.5 h-3.5 rounded-full border border-black/40"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                    )}
                  </div>
                  <span className={`text-[11px] leading-snug ${selected ? 'text-white/90' : 'text-slate-400'}`}>
                    {theme.tagline}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Playlists Section */}
        <section className="glass-surface rounded-2xl p-4 sm:p-5">
          <h2 className="font-display text-sm font-bold text-white flex items-center gap-2 mb-4">
            <Server className="w-4 h-4 accent-text" />
            Minhas Playlists ({playlists.length})
          </h2>

          <div className="space-y-2.5">
            {playlists.map((pl) => {
              const isActive = pl.id === activePlaylistId;
              const isSyncing = syncingId === pl.id;
              return (
                <div
                  key={pl.id}
                  className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                    isActive
                      ? 'accent-soft-bg accent-border'
                      : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white truncate">{pl.name}</span>
                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-bold uppercase text-slate-200">
                        {pl.type === 'xtream' ? 'Xtream API' : pl.type === 'm3u' ? 'M3U / M3U8' : 'Demo'}
                      </span>
                      {isActive && (
                        <span className="px-2 py-0.5 rounded-md accent-bg text-[10px] font-bold">
                          Ativa
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300/80 mt-1 truncate">
                      {pl.type === 'xtream'
                        ? `${pl.xtream?.serverUrl} · usuário: ${pl.xtream?.username}`
                        : pl.type === 'm3u'
                          ? pl.m3u?.url || pl.m3u?.fileName || 'Arquivo local'
                          : 'Streams públicos/abertos de demonstração'}
                    </p>
                    {pl.stats && (
                      <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        {pl.stats.live} canais · {pl.stats.movies} filmes · {pl.stats.series} séries
                        {pl.accountInfo?.status ? ` · Status: ${pl.accountInfo.status}` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectPlaylist(pl.id)}
                        className="px-3.5 py-2 rounded-xl accent-bg text-xs font-bold cursor-pointer"
                      >
                        Usar
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => onRefreshPlaylist(pl)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                      title="Atualizar catálogo"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>Atualizar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePlaylist(pl.id)}
                      className="p-2 rounded-xl bg-white/10 hover:bg-rose-600 text-slate-200 hover:text-white transition cursor-pointer"
                      title="Remover lista"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Smart Organization & Shortcuts */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="glass-surface rounded-2xl p-4 sm:p-5">
            <h2 className="font-display text-sm font-bold text-white flex items-center gap-2 mb-3">
              <Layers className="w-4 h-4 accent-text" />
              Organização Inteligente
            </h2>
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-slate-100">
                  Agrupar versões em TV ao Vivo e Filmes (4K, FHD, HD, SD, [L])
                </p>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                  Unifica sinais repetidos do mesmo canal na TV e versões duplicadas do mesmo filme em um único item com seletor rápido de qualidade.
                </p>
              </div>
              <input
                type="checkbox"
                checked={groupDuplicates}
                onChange={onToggleGroupDuplicates}
                className="mt-1 w-4 h-4 accent-blue-600 cursor-pointer shrink-0"
              />
            </label>
          </section>

          <section className="glass-surface rounded-2xl p-4 sm:p-5">
            <h2 className="font-display text-sm font-bold text-white flex items-center gap-2 mb-3">
              <Keyboard className="w-4 h-4 accent-text" />
              Atalhos (Desktop / Controle TV)
            </h2>
            <ul className="text-xs text-slate-400 space-y-1.5">
              <li className="flex justify-between">
                <span>Busca rápida</span>
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 font-mono">/</kbd>
              </li>
              <li className="flex justify-between">
                <span>Tela cheia no player</span>
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 font-mono">F</kbd>
              </li>
              <li className="flex justify-between">
                <span>Canal anterior (Recall)</span>
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 font-mono">R</kbd>
              </li>
              <li className="flex justify-between">
                <span>Trocar canal em tela cheia</span>
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 font-mono">↑ / ↓</kbd>
              </li>
              <li className="flex justify-between">
                <span>Sair do player / modal</span>
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 font-mono">ESC</kbd>
              </li>
            </ul>
          </section>
        </div>

        {/* Profile & Parental Control Quick Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="glass-surface rounded-2xl p-4 sm:p-5">
            <h2 className="font-display text-sm font-bold text-white flex items-center gap-2 mb-3">
              <User className="w-4 h-4 accent-text" />
              Nome do Perfil
            </h2>
            <input
              type="text"
              value={profileName}
              onChange={(e) => onChangeProfileName(e.target.value)}
              placeholder="Ex.: Eduardo"
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/35 border border-white/10 text-sm text-white placeholder-slate-500"
            />
          </section>

          <section className="glass-surface rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold text-white flex items-center gap-2">
                <Baby className="w-4 h-4 accent-text" />
                Controle Parental · VISTUNO KIDS
              </h2>
              <p className="text-xs text-[#8996A8] mt-1">
                {hasParentalPin
                  ? 'PIN de 4 dígitos configurado para proteger a saída do Modo Infantil.'
                  : 'Nenhum PIN configurado ainda. Configure diretamente na aba Infantil.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenKidsMode}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl accent-bg text-xs font-extrabold cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Abrir Modo Infantil
              </button>
              {hasParentalPin && (
                <button
                  type="button"
                  onClick={onClearParentalPin}
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-rose-600 text-xs font-semibold text-slate-200 transition cursor-pointer"
                >
                  Remover PIN
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Privacy Notice */}
        <div className="p-4 rounded-2xl bg-emerald-950/60 border border-emerald-500/30 flex items-start gap-3 text-xs">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-emerald-300">Privacidade 100% Local · VISTUNO v1.0</p>
            <p className="text-slate-300 mt-0.5 leading-relaxed">
              O VISTUNO roda integralmente no seu dispositivo (Web / Smart TV / Android). Nenhuma credencial, URL de lista ou histórico é enviado para servidores externos.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
