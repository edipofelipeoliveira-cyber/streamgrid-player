import React from 'react';
import {
  Check,
  Keyboard,
  Layers,
  Palette,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SKELETON_THEMES, type AccentId, type PlaylistSource } from '../types/media';

interface SettingsViewProps {
  playlists: PlaylistSource[];
  activePlaylistId: string | null;
  syncingId: string | null;
  accent: AccentId;
  groupDuplicates: boolean;
  onChangeAccent: (accent: AccentId) => void;
  onToggleGroupDuplicates: () => void;
  onSelectPlaylist: (id: string) => void;
  onRefreshPlaylist: (pl: PlaylistSource) => void;
  onDeletePlaylist: (id: string) => void;
  onOpenAddModal: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  playlists,
  activePlaylistId,
  syncingId,
  accent,
  groupDuplicates,
  onChangeAccent,
  onToggleGroupDuplicates,
  onSelectPlaylist,
  onRefreshPlaylist,
  onDeletePlaylist,
  onOpenAddModal,
}) => {
  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-5 pb-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg sm:text-xl font-extrabold text-surface-50">Listas e Aparência</h1>
            <p className="text-xs text-surface-400 mt-0.5">
              Gerencie suas fontes (Xtream, M3U ou Demo) e troque o tema Skeleton v5 ao vivo.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="btn preset-filled-primary-500 rounded-xl text-xs font-bold shadow cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Lista</span>
          </button>
        </div>

        {/* Skeleton v5 Live Theme Gallery */}
        <section className="card glass-surface rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h2 className="font-display text-sm font-bold text-surface-50 flex items-center gap-2">
              <Palette className="w-4 h-4 text-primary-400" />
              Temas Skeleton v5 (OKLCH Adaptativo)
            </h2>
            <span className="badge preset-tonal-primary text-[10px] font-bold">
              <Sparkles className="w-3 h-3" />
              8 temas
            </span>
          </div>
          <p className="text-xs text-surface-400 mb-4">
            Cada tema transforma toda a paleta de superfícies, contraste, brilho ambiente e botões do app instantaneamente.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {SKELETON_THEMES.map((theme) => {
              const selected = theme.id === accent;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onChangeAccent(theme.id)}
                  className={`p-3 rounded-2xl border text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-2.5 ${
                    selected
                      ? 'preset-filled-primary-500 border-transparent shadow-lg'
                      : 'bg-surface-900/70 border-surface-500/20 text-surface-100 hover:border-primary-400/50 hover:bg-surface-800/70'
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
                  <span className={`text-[10px] leading-snug ${selected ? 'opacity-90' : 'text-surface-400'}`}>
                    {theme.tagline}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Playlists Section */}
        <section className="card glass-surface rounded-2xl p-4 sm:p-5">
          <h2 className="font-display text-sm font-bold text-surface-50 flex items-center gap-2 mb-4">
            <Server className="w-4 h-4 text-primary-400" />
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
                      ? 'preset-tonal-primary border-primary-500/40'
                      : 'bg-surface-900/60 border-surface-500/20'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-surface-50 truncate">{pl.name}</span>
                      <span className="badge preset-tonal-surface text-[10px] font-bold uppercase">
                        {pl.type === 'xtream' ? 'Xtream API' : pl.type === 'm3u' ? 'M3U / M3U8' : 'Demo'}
                      </span>
                      {isActive && (
                        <span className="badge preset-filled-primary-500 text-[10px] font-bold">
                          Ativa
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-surface-400 mt-1 truncate">
                      {pl.type === 'xtream'
                        ? `${pl.xtream?.serverUrl} · usuário: ${pl.xtream?.username}`
                        : pl.type === 'm3u'
                          ? pl.m3u?.url || pl.m3u?.fileName || 'Arquivo local'
                          : 'Streams públicos/abertos de demonstração'}
                    </p>
                    {pl.stats && (
                      <p className="text-[11px] text-surface-400/80 mt-1 tabular-nums">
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
                        className="btn btn-sm preset-filled-primary-500 rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        Usar
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => onRefreshPlaylist(pl)}
                      className="btn btn-sm preset-tonal-surface rounded-xl text-xs font-medium cursor-pointer"
                      title="Atualizar catálogo"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>Atualizar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePlaylist(pl.id)}
                      className="btn-icon btn-icon-sm preset-tonal-surface hover:preset-filled-error-500 rounded-xl cursor-pointer"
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
          <section className="card glass-surface rounded-2xl p-4 sm:p-5">
            <h2 className="font-display text-sm font-bold text-surface-50 flex items-center gap-2 mb-3">
              <Layers className="w-4 h-4 text-primary-400" />
              Organização Inteligente
            </h2>
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-surface-100">
                  Agrupar versões em TV ao Vivo e Filmes (4K, FHD, HD, SD, [L])
                </p>
                <p className="text-[11px] text-surface-400 mt-1 leading-relaxed">
                  Unifica sinais repetidos do mesmo canal na TV e versões duplicadas do mesmo filme em um único item com seletor rápido de qualidade.
                </p>
              </div>
              <input
                type="checkbox"
                checked={groupDuplicates}
                onChange={onToggleGroupDuplicates}
                className="checkbox mt-1 cursor-pointer shrink-0"
              />
            </label>
          </section>

          <section className="card glass-surface rounded-2xl p-4 sm:p-5">
            <h2 className="font-display text-sm font-bold text-surface-50 flex items-center gap-2 mb-3">
              <Keyboard className="w-4 h-4 text-primary-400" />
              Atalhos (Desktop / Controle TV)
            </h2>
            <ul className="text-xs text-surface-400 space-y-1.5">
              <li className="flex justify-between">
                <span>Busca rápida</span>
                <kbd className="kbd">/</kbd>
              </li>
              <li className="flex justify-between">
                <span>Tela cheia no player</span>
                <kbd className="kbd">F</kbd>
              </li>
              <li className="flex justify-between">
                <span>Canal anterior (Recall)</span>
                <kbd className="kbd">R</kbd>
              </li>
              <li className="flex justify-between">
                <span>Trocar canal em tela cheia</span>
                <kbd className="kbd">↑ / ↓</kbd>
              </li>
              <li className="flex justify-between">
                <span>Sair do player / modal</span>
                <kbd className="kbd">ESC</kbd>
              </li>
            </ul>
          </section>
        </div>

        {/* Privacy Notice */}
        <div className="card preset-tonal-success border border-success-500/25 rounded-2xl p-4 flex items-start gap-3 text-xs">
          <ShieldCheck className="w-5 h-5 text-success-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-success-300">Privacidade 100% Local · Powered by Skeleton v5</p>
            <p className="text-surface-300 mt-0.5 leading-relaxed">
              O StreamGrid v1.0 roda integralmente no seu dispositivo (browser/PWA). Nenhuma credencial, URL de lista ou histórico é enviado para servidores externos.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
