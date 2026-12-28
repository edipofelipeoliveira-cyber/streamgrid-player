import React, { useState } from 'react';
import {
  CheckCircle,
  CircleNotch,
  FileText,
  Globe,
  HardDrives,
  Info,
  Key,
  Play,
  Sparkle,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import { VistunoLogo } from './VistunoLogo';
import type { M3uConfig, PlaylistSource, PlaylistType, XtreamConfig } from '../types/media';
import { DEFAULT_CLOUDFLARE_PROXY, isNativeAndroidApp } from '../config/proxy';

interface PlaylistModalProps {
  isWelcome?: boolean;
  editingPlaylist?: PlaylistSource | null;
  onClose?: () => void;
  onAddXtream: (name: string, config: XtreamConfig) => Promise<void>;
  onAddM3u: (name: string, config: M3uConfig) => Promise<void>;
  onUpdatePlaylist?: (
    id: string,
    name: string,
    updates: { xtream?: XtreamConfig; m3u?: M3uConfig }
  ) => Promise<void>;
  onLoadDemo: () => Promise<void>;
}

const MAX_LOCAL_FILE_BYTES = 25 * 1024 * 1024; // 25 MB safety limit per SRC-15

export const PlaylistModal: React.FC<PlaylistModalProps> = ({
  isWelcome = false,
  editingPlaylist = null,
  onClose,
  onAddXtream,
  onAddM3u,
  onUpdatePlaylist,
  onLoadDemo,
}) => {
  const isEditing = Boolean(editingPlaylist);
  const [tab, setTab] = useState<PlaylistType>(() => editingPlaylist?.type || 'xtream');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [xtName, setXtName] = useState(() =>
    editingPlaylist?.type === 'xtream' ? editingPlaylist.name : 'Minha Lista IPTV'
  );
  const [xtUrl, setXtUrl] = useState(() => editingPlaylist?.xtream?.serverUrl || '');
  const [xtUser, setXtUser] = useState(() => editingPlaylist?.xtream?.username || '');
  const [xtPass, setXtPass] = useState(() => editingPlaylist?.xtream?.password || '');
  const [xtProxy, setXtProxy] = useState(() =>
    editingPlaylist?.type === 'xtream' ? editingPlaylist.xtream?.proxyUrl || '' : DEFAULT_CLOUDFLARE_PROXY
  );
  const [xtFormat, setXtFormat] = useState<'m3u8' | 'ts'>(
    () => editingPlaylist?.xtream?.streamFormat || 'm3u8'
  );

  const [m3uName, setM3uName] = useState(() =>
    editingPlaylist?.type === 'm3u' ? editingPlaylist.name : 'Lista M3U'
  );
  const [m3uUrl, setM3uUrl] = useState(() => editingPlaylist?.m3u?.url || '');
  const [m3uEpgUrl, setM3uEpgUrl] = useState(() => editingPlaylist?.m3u?.epgUrl || '');
  const [m3uProxy, setM3uProxy] = useState(() =>
    editingPlaylist?.type === 'm3u' ? editingPlaylist.m3u?.proxyUrl || '' : DEFAULT_CLOUDFLARE_PROXY
  );
  const [m3uFileName, setM3uFileName] = useState<string | undefined>(() => editingPlaylist?.m3u?.fileName);
  const [m3uRaw, setM3uRaw] = useState<string | undefined>(undefined);
  const [epgRaw, setEpgRaw] = useState<string | undefined>(undefined);
  const [epgFileName, setEpgFileName] = useState<string | undefined>(undefined);
  const [demoName, setDemoName] = useState(() =>
    editingPlaylist?.type === 'demo' ? editingPlaylist.name : 'Catálogo Demonstração'
  );

  const handleFileRead = (file: File, target: 'm3u' | 'epg') => {
    setError(null);
    if (file.size > MAX_LOCAL_FILE_BYTES) {
      setError('Arquivo excede o limite seguro de 25 MB no navegador. Utilize uma URL remota ou lista menor.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (target === 'm3u') {
        setM3uRaw(text);
        setM3uFileName(file.name);
        if (!m3uName || m3uName === 'Lista M3U') {
          setM3uName(file.name.replace(/\.(m3u8?|txt)$/i, ''));
        }
      } else {
        setEpgRaw(text);
        setEpgFileName(file.name);
      }
    };
    reader.readAsText(file);
  };

  const handleSubmitXtream = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!xtUrl.trim() || !xtUser.trim() || !xtPass.trim()) {
      setError('Preencha a URL do servidor, usuário e senha.');
      return;
    }
    setBusy(true);
    try {
      const nextConfig: XtreamConfig = {
        serverUrl: xtUrl.trim(),
        username: xtUser.trim(),
        password: xtPass.trim(),
        proxyUrl: xtProxy.trim() || undefined,
        streamFormat: xtFormat,
      };
      if (editingPlaylist && onUpdatePlaylist) {
        await onUpdatePlaylist(editingPlaylist.id, xtName.trim() || 'Lista Xtream', { xtream: nextConfig });
      } else {
        await onAddXtream(xtName.trim() || 'Lista Xtream', nextConfig);
      }
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao conectar na lista Xtream.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitM3u = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!m3uUrl.trim() && !m3uRaw && !editingPlaylist?.m3u?.fileName) {
      setError('Informe uma URL M3U/M3U8 ou selecione um arquivo local.');
      return;
    }
    setBusy(true);
    try {
      const nextConfig: M3uConfig = {
        url: m3uUrl.trim() || undefined,
        epgUrl: m3uEpgUrl.trim() || undefined,
        proxyUrl: m3uProxy.trim() || undefined,
        fileName: m3uFileName,
        rawContent: m3uRaw,
        rawEpgContent: epgRaw,
      };
      if (editingPlaylist && onUpdatePlaylist) {
        await onUpdatePlaylist(editingPlaylist.id, m3uName.trim() || 'Lista M3U', { m3u: nextConfig });
      } else {
        await onAddM3u(m3uName.trim() || 'Lista M3U', nextConfig);
      }
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao importar lista M3U.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async () => {
    setError(null);
    setBusy(true);
    try {
      if (editingPlaylist && onUpdatePlaylist) {
        await onUpdatePlaylist(editingPlaylist.id, demoName.trim() || 'Catálogo Demonstração', {});
      } else {
        await onLoadDemo();
      }
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar demonstração.');
    } finally {
      setBusy(false);
    }
  };

  const content = (
    <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-surface border border-white/10 rounded-t-[16px] sm:rounded-[12px] shadow-2xl overflow-hidden">
      <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-canvas/60 shrink-0">
        <VistunoLogo
          size="md"
          subtitle={
            isEditing
              ? `Editar lista: ${editingPlaylist?.name}`
              : isWelcome
                ? 'Reprodutor multimídia independente'
                : 'Adicionar nova fonte de mídia'
          }
        />
        {!isWelcome && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-[8px] text-muted hover:text-ink hover:bg-white/10 cursor-pointer"
          >
            <X size={18} weight="bold" />
          </button>
        )}
      </div>

      {/* 3 Mode Tabs (hidden while editing an existing playlist's type) */}
      {!isEditing && (
        <div className="grid grid-cols-3 gap-2 p-4 bg-canvas/40 border-b border-white/10 shrink-0">
          {[
            { id: 'xtream' as const, label: 'Xtream API', sub: 'URL + Usuário + Senha', icon: Key },
            { id: 'm3u' as const, label: 'M3U / M3U8', sub: 'URL ou Arquivo Local', icon: FileText },
            { id: 'demo' as const, label: 'Demonstração', sub: 'Streams Públicos', icon: Sparkle },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-[8px] text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? 'bg-elevated border-accent text-ink'
                    : 'bg-canvas/50 border-white/10 text-muted hover:text-ink'
                }`}
              >
                <Icon size={17} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />
                <span>{item.label}</span>
                <span className="hidden sm:inline text-[10px] font-normal text-muted">{item.sub}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-6">
        {error && (
          <div className="mb-4 p-3.5 rounded-[8px] bg-live/15 border border-live/40 text-ink text-xs leading-relaxed">
            {error}
          </div>
        )}

        {tab === 'xtream' && (
          <form onSubmit={handleSubmitXtream} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-muted mb-1.5">Nome da lista</label>
              <input
                type="text"
                value={xtName}
                onChange={(e) => setXtName(e.target.value)}
                placeholder="Ex.: Minha TV Sala"
                className="w-full px-3.5 py-2.5 rounded-[8px] bg-canvas border border-white/10 text-sm text-ink placeholder-muted"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted mb-1.5">URL do Servidor</label>
              <div className="relative">
                <HardDrives size={16} weight="regular" className="text-muted absolute left-3.5 top-3" />
                <input
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={xtUrl}
                  onChange={(e) => setXtUrl(e.target.value)}
                  placeholder="http://servidor.exemplo:8080"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-[8px] bg-canvas border border-white/10 text-sm text-ink placeholder-muted"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">Usuário</label>
                <input
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={xtUser}
                  onChange={(e) => setXtUser(e.target.value)}
                  placeholder="Seu usuário"
                  className="w-full px-3.5 py-2.5 rounded-[8px] bg-canvas border border-white/10 text-sm text-ink placeholder-muted"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">Senha</label>
                <input
                  type="password"
                  value={xtPass}
                  onChange={(e) => setXtPass(e.target.value)}
                  placeholder="Sua senha"
                  className="w-full px-3.5 py-2.5 rounded-[8px] bg-canvas border border-white/10 text-sm text-ink placeholder-muted"
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] text-accent font-medium">
                <CheckCircle size={15} weight="fill" className="shrink-0" />
                <span>
                  {isNativeAndroidApp()
                    ? 'App Android — conexão direta'
                    : xtProxy
                      ? 'Proxy HTTPS/CORS ativo'
                      : 'Conexão direta'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="text-xs font-medium text-muted hover:text-ink cursor-pointer"
              >
                {showAdvanced ? 'Ocultar avançado' : 'Avançado'}
              </button>
            </div>

            {showAdvanced && (
              <div className="p-4 rounded-[8px] bg-canvas border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted">Formato preferido (Ao Vivo)</span>
                  <div className="flex gap-2">
                    {(['m3u8', 'ts'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setXtFormat(fmt)}
                        className={`px-3 py-1 rounded-[6px] text-xs font-semibold border cursor-pointer ${
                          xtFormat === fmt
                            ? 'bg-accent text-accent-fg border-transparent font-bold'
                            : 'border-white/10 text-muted'
                        }`}
                      >
                        .{fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1">CORS Proxy URL (opcional)</label>
                  <input
                    type="text"
                    value={xtProxy}
                    onChange={(e) => setXtProxy(e.target.value)}
                    placeholder="https://seu-proxy.workers.dev/?url={url}"
                    className="w-full px-3 py-2 rounded-[8px] bg-surface border border-white/10 text-xs text-ink"
                  />
                  <p className="text-[11px] text-muted mt-1.5 flex items-start gap-1.5">
                    <Info size={14} weight="regular" className="shrink-0 mt-0.5 text-accent-alt" />
                    <span>Suas credenciais ficam salvas apenas no seu dispositivo.</span>
                  </p>
                </div>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={busy}
                className="w-full sm:w-auto sm:ml-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-[8px] bg-accent text-accent-fg text-sm font-bold disabled:opacity-60 cursor-pointer"
              >
                {busy ? <CircleNotch size={16} weight="bold" className="animate-spin" /> : <Play size={16} weight="fill" />}
                {busy ? (isEditing ? 'Salvando...' : 'Conectando...') : isEditing ? 'Salvar Alterações' : 'Conectar e Carregar'}
              </button>
            </div>
          </form>
        )}

        {tab === 'm3u' && (
          <form onSubmit={handleSubmitM3u} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-muted mb-1.5">Nome da lista</label>
              <input
                type="text"
                value={m3uName}
                onChange={(e) => setM3uName(e.target.value)}
                placeholder="Ex.: Canais Abertos"
                className="w-full px-3.5 py-2.5 rounded-[8px] bg-canvas border border-white/10 text-sm text-ink"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted mb-1.5">URL da playlist (.m3u / .m3u8)</label>
              <div className="relative">
                <Globe size={16} weight="regular" className="text-muted absolute left-3.5 top-3" />
                <input
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  value={m3uUrl}
                  onChange={(e) => setM3uUrl(e.target.value)}
                  placeholder="https://exemplo.com/lista.m3u8"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-[8px] bg-canvas border border-white/10 text-sm text-ink"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col items-center justify-center p-4 rounded-[10px] border border-dashed border-white/15 bg-canvas hover:border-accent cursor-pointer transition text-center">
                <UploadSimple size={20} weight="regular" className="text-accent mb-1.5" />
                <span className="text-xs font-semibold text-ink truncate max-w-full">
                  {m3uFileName || 'Selecionar .M3U / .M3U8'}
                </span>
                <span className="text-[10px] text-muted mt-0.5">Processado localmente (máx. 25 MB)</span>
                <input
                  type="file"
                  accept=".m3u,.m3u8,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileRead(f, 'm3u');
                  }}
                />
              </label>

              <label className="flex flex-col items-center justify-center p-4 rounded-[10px] border border-dashed border-white/15 bg-canvas hover:border-accent cursor-pointer transition text-center">
                <FileText size={20} weight="regular" className="text-muted mb-1.5" />
                <span className="text-xs font-semibold text-ink truncate max-w-full">
                  {epgFileName || 'EPG XMLTV local (opcional)'}
                </span>
                <span className="text-[10px] text-muted mt-0.5">Arquivo .xml de programação</span>
                <input
                  type="file"
                  accept=".xml"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileRead(f, 'epg');
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">URL do EPG XMLTV (opcional)</label>
                <input
                  type="text"
                  value={m3uEpgUrl}
                  onChange={(e) => setM3uEpgUrl(e.target.value)}
                  placeholder="https://exemplo.com/epg.xml"
                  className="w-full px-3.5 py-2 rounded-[8px] bg-canvas border border-white/10 text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">CORS Proxy (opcional)</label>
                <input
                  type="text"
                  value={m3uProxy}
                  onChange={(e) => setM3uProxy(e.target.value)}
                  placeholder="https://proxy.exemplo/?url={url}"
                  className="w-full px-3.5 py-2 rounded-[8px] bg-canvas border border-white/10 text-xs text-ink"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={busy}
                className="w-full sm:w-auto sm:ml-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-[8px] bg-accent text-accent-fg text-sm font-bold disabled:opacity-60 cursor-pointer"
              >
                {busy ? <CircleNotch size={16} weight="bold" className="animate-spin" /> : <Play size={16} weight="fill" />}
                {busy ? (isEditing ? 'Salvando...' : 'Importando...') : isEditing ? 'Salvar Alterações' : 'Importar Lista'}
              </button>
            </div>
          </form>
        )}

        {tab === 'demo' && (
          <div className="space-y-4">
            {isEditing ? (
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">Nome da lista</label>
                <input
                  type="text"
                  value={demoName}
                  onChange={(e) => setDemoName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[8px] bg-canvas border border-white/10 text-sm text-ink"
                />
              </div>
            ) : (
              <div className="p-4 rounded-[10px] bg-canvas border border-white/10 space-y-2">
                <p className="text-sm font-semibold text-ink">Catálogo Público de Demonstração</p>
                <p className="text-xs text-muted leading-relaxed">
                  Explore toda a interface com streams abertos (Blender Foundation / Apple / Mux) sem precisar cadastrar uma lista.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={handleDemo}
              disabled={busy}
              className="w-full sm:w-auto sm:ml-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-[8px] bg-accent text-accent-fg text-sm font-bold disabled:opacity-60 cursor-pointer"
            >
              {busy ? <CircleNotch size={16} weight="bold" className="animate-spin" /> : <Play size={16} weight="fill" />}
              {isEditing ? 'Salvar Nome' : 'Iniciar Demonstração'}
            </button>
          </div>
        )}
      </div>

      <div className="px-6 py-3 bg-canvas/70 border-t border-white/10 text-[11px] text-muted flex items-center justify-between gap-2 pb-safe sm:pb-3 shrink-0">
        <span>O VISTUNO é apenas um reprodutor e não fornece listas nem conteúdo.</span>
        <span>v1.0</span>
      </div>
    </div>
  );

  if (isWelcome) {
    return (
      <div className="fixed inset-0 w-full h-full flex items-end sm:items-center justify-center sm:p-4 bg-canvas overflow-y-auto">
        {content}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80"
      onClick={onClose}
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-2xl">
        {content}
      </div>
    </div>
  );
};
