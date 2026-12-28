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
  Trash2,
} from 'lucide-react';
import { ACCENT_THEMES, type AccentId, type PlaylistSource } from '../types/media';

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
    <div className="flex-1 overflow-y-auto p-6 bg-[#0b0f17]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">Listas e Aparência</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Gerencie suas fontes (Xtream, M3U ou Demo) e personalize o visual do player.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl accent-bg text-white text-xs font-semibold hover:brightness-110 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nova Lista
          </button>
        </div>

        {/* Playlists Section */}
        <section className="bg-[#111827] border border-white/10 rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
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
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                    isActive ? 'accent-soft-bg accent-border' : 'bg-[#0b0f17] border-white/5'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">{pl.name}</span>
                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-semibold uppercase text-slate-300">
                        {pl.type === 'xtream' ? 'Xtream API' : pl.type === 'm3u' ? 'M3U / M3U8' : 'Demo'}
                      </span>
                      {isActive && (
                        <span className="px-2 py-0.5 rounded-md accent-bg text-[10px] font-semibold text-white">
                          Ativa
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-1 truncate">
                      {pl.type === 'xtream'
                        ? `${pl.xtream?.serverUrl} · usuário: ${pl.xtream?.username}`
                        : pl.type === 'm3u'
                          ? pl.m3u?.url || pl.m3u?.fileName || 'Arquivo local'
                          : 'Streams públicos/abertos de demonstração'}
                    </p>
                    {pl.stats && (
                      <p className="text-[11px] text-slate-500 mt-1">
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
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                      >
                        Usar
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => onRefreshPlaylist(pl)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-200 disabled:opacity-50 cursor-pointer"
                      title="Atualizar catálogo"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      Atualizar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePlaylist(pl.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/80 text-slate-400 hover:text-white transition cursor-pointer"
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

        {/* Accent Color Picker (Inspired by TiviMate customizable UI) */}
        <section className="bg-[#111827] border border-white/10 rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-1">
            <Palette className="w-4 h-4 accent-text" />
            Cor de Destaque (Tema)
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            Personalize a cor principal dos botões, guias e foco de navegação.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {ACCENT_THEMES.map((theme) => {
              const selected = theme.id === accent;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onChangeAccent(theme.id)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-medium transition cursor-pointer ${
                    selected
                      ? 'bg-white text-slate-950 border-white font-semibold'
                      : 'bg-[#0b0f17] border-white/10 text-slate-200 hover:border-white/25'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="w-4 h-4 rounded-full shrink-0 border border-white/20"
                      style={{ backgroundColor: theme.hex }}
                    />
                    {theme.label}
                  </span>
                  {selected && <Check className="w-4 h-4" />}
                </button>
              );
            })}
          </div>
        </section>

        {/* Smart Organization & Shortcuts */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="bg-[#111827] border border-white/10 rounded-2xl p-5">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
              <Layers className="w-4 h-4 accent-text" />
              Organização Inteligente
            </h2>
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-medium text-slate-200">Agrupar filmes duplicados ([4K], [FHD], [L])</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Combina versões repetidas do mesmo título em um único card limpo com seletor de qualidade interno.
                </p>
              </div>
              <input
                type="checkbox"
                checked={groupDuplicates}
                onChange={onToggleGroupDuplicates}
                className="mt-1 w-4 h-4 accent-blue-600 cursor-pointer"
              />
            </label>
          </section>

          <section className="bg-[#111827] border border-white/10 rounded-2xl p-5">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
              <Keyboard className="w-4 h-4 accent-text" />
              Atalhos de Teclado / Controle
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

        {/* Privacy Notice */}
        <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 flex items-start gap-3 text-xs text-slate-300">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-emerald-300">Privacidade 100% Local</p>
            <p className="text-slate-400 mt-0.5 leading-relaxed">
              O StreamGrid roda integralmente no seu dispositivo (browser/PWA). Nenhuma credencial, URL de lista ou histórico é enviado para servidores nossos.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
