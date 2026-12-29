import React, { useRef, useState } from 'react';
import {
  CheckCircle,
  CircleNotch,
  Eye,
  EyeSlash,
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
import {
  loadTermsAcceptance,
  saveTermsAcceptance,
  VISTUNO_SITE_URL,
} from '../services/vistunoAccount';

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

const MAX_LOCAL_FILE_BYTES = 25 * 1024 * 1024; // 25 MB safety limit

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
  const [showPassword, setShowPassword] = useState(false);
  const [termsAlreadyAccepted] = useState(() => loadTermsAcceptance().accepted);
  const [termsChecked, setTermsChecked] = useState(() => loadTermsAcceptance().accepted);
  const requireTermsCheckbox = !isEditing && !termsAlreadyAccepted;

  const ensureTermsAccepted = (): boolean => {
    if (!requireTermsCheckbox) return true;
    if (!termsChecked) {
      setError('Marque a caixa de confirmação dos Termos de Uso e Privacidade para continuar.');
      return false;
    }
    saveTermsAcceptance();
    return true;
  };

  const [xtName, setXtName] = useState(() =>
    editingPlaylist?.type === 'xtream' ? editingPlaylist.name : 'Minha Lista'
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

  // Refs for smooth TV soft-keyboard Next -> Next -> Submit flow
  const xtUrlRef = useRef<HTMLInputElement | null>(null);
  const xtUserRef = useRef<HTMLInputElement | null>(null);
  const xtPassRef = useRef<HTMLInputElement | null>(null);
  const xtSubmitRef = useRef<HTMLButtonElement | null>(null);
  const m3uFileInputRef = useRef<HTMLInputElement | null>(null);
  const epgFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileRead = (file: File, target: 'm3u' | 'epg') => {
    setError(null);
    if (file.size > MAX_LOCAL_FILE_BYTES) {
      setError('Arquivo excede o limite seguro de 25 MB. Utilize uma URL remota ou lista menor.');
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
    if (!ensureTermsAccepted()) return;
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
    if (!ensureTermsAccepted()) return;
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
    if (!ensureTermsAccepted()) return;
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

  const modeItems = [
    {
      id: 'xtream' as const,
      label: 'Xtream Codes',
      sub: 'Servidor, usuário e senha',
      icon: Key,
    },
    {
      id: 'm3u' as const,
      label: 'Lista M3U / M3U8',
      sub: 'Link remoto ou arquivo',
      icon: FileText,
    },
    {
      id: 'demo' as const,
      label: 'Demonstração',
      sub: 'TV Aberta BR e testes livres',
      icon: Sparkle,
    },
  ];

  const content = (
    <div
      data-tv-scope="modal"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Editar lista' : 'Conectar playlist'}
      className="vistuno-modal-in vistuno-dock-surface w-full max-w-4xl max-h-[92vh] flex flex-col lg:flex-row bg-surface border border-white/[0.09] rounded-t-[20px] sm:rounded-[20px] overflow-hidden"
    >
      {/* LEFT 10-FOOT SIDEBAR: Brand + Large D-Pad Source Selector + Remote Legend */}
      <aside className="lg:w-[300px] shrink-0 bg-canvas/70 border-b lg:border-b-0 lg:border-r border-white/[0.08] p-5 sm:p-7 flex flex-col justify-between gap-5">
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <VistunoLogo size="md" />
            {!isWelcome && onClose && (
              <button
                type="button"
                data-focusable="true"
                onClick={onClose}
                aria-label="Fechar"
                className="lg:hidden w-10 h-10 rounded-[10px] bg-elevated text-ink flex items-center justify-center cursor-pointer"
              >
                <X size={18} weight="bold" />
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-ink leading-tight">
              {isEditing
                ? `Editar lista`
                : isWelcome
                  ? 'Conecte sua lista'
                  : 'Adicionar fonte'}
            </h1>
            <p className="text-[13px] text-muted leading-relaxed">
              {isEditing
                ? editingPlaylist?.name
                : 'Escolha como deseja carregar seus canais, filmes e séries.'}
            </p>
          </div>

          {!isEditing && (
            <nav className="grid grid-cols-3 lg:grid-cols-1 gap-2" aria-label="Tipo de lista">
              {modeItems.map((item, idx) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    data-tv-autofocus={isWelcome && idx === 0 ? 'true' : undefined}
                    onClick={() => {
                      setTab(item.id);
                      setError(null);
                    }}
                    className={`tv-compact-focus flex flex-col lg:flex-row items-center lg:items-center gap-2 lg:gap-3.5 px-3 py-3 lg:px-4 lg:py-3.5 rounded-[12px] text-center lg:text-left border cursor-pointer transition-colors ${
                      active
                        ? 'bg-elevated border-accent text-ink'
                        : 'bg-surface/60 border-white/[0.08] text-muted hover:text-ink hover:bg-elevated/70'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${
                        active ? 'bg-accent text-accent-fg' : 'bg-canvas text-muted'
                      }`}
                    >
                      <Icon size={18} weight={active ? 'fill' : 'regular'} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] sm:text-[14px] font-semibold leading-tight truncate">
                        {item.label}
                      </span>
                      <span className="hidden lg:block text-[11px] text-muted truncate mt-0.5">{item.sub}</span>
                    </span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* 10-foot TV Remote Legend */}
        <div className="hidden lg:flex flex-col gap-2 pt-4 border-t border-white/[0.07] text-[11px] text-muted">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-[6px] bg-elevated text-ink font-mono-meta">↑↓←→</span>
            <span>Navegar</span>
            <span className="px-2 py-0.5 rounded-[6px] bg-elevated text-ink font-mono-meta">OK</span>
            <span>Selecionar</span>
          </div>
          <p className="text-[11px] text-muted/80 leading-relaxed">
            O VISTUNO é apenas um reprodutor e não fornece listas nem conteúdo.
          </p>
        </div>
      </aside>

      {/* RIGHT 10-FOOT FORM STAGE */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {!isWelcome && onClose && (
          <div className="hidden lg:flex items-center justify-end px-6 pt-4 pb-0 shrink-0">
            <button
              type="button"
              data-focusable="true"
              onClick={onClose}
              aria-label="Fechar janela"
              className="tv-compact-focus inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-elevated text-muted hover:text-ink text-xs font-semibold cursor-pointer"
            >
              <X size={15} weight="bold" />
              <span>Fechar</span>
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 sm:p-7">
          {error && (
            <div className="mb-5 p-4 rounded-[12px] bg-live/15 border border-live/40 text-ink text-sm leading-relaxed">
              {error}
            </div>
          )}

          {tab === 'xtream' && (
            <form onSubmit={handleSubmitXtream} className="space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-ink/90 mb-1.5">URL do Servidor</label>
                <div className="relative">
                  <HardDrives size={18} weight="regular" className="text-muted absolute left-3.5 top-3.5 pointer-events-none" />
                  <input
                    ref={xtUrlRef}
                    type="text"
                    inputMode="url"
                    enterKeyHint="next"
                    autoCapitalize="none"
                    autoCorrect="off"
                    data-focusable="true"
                    data-tv-autofocus={!isWelcome ? 'true' : undefined}
                    value={xtUrl}
                    onChange={(e) => setXtUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        xtUserRef.current?.focus();
                      }
                    }}
                    placeholder="http://servidor.exemplo"
                    className="w-full pl-11 pr-4 py-3 rounded-[12px] bg-canvas border border-white/[0.12] text-[15px] text-ink placeholder-muted"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-semibold text-ink/90 mb-1.5">Usuário</label>
                  <input
                    ref={xtUserRef}
                    type="text"
                    enterKeyHint="next"
                    autoCapitalize="none"
                    autoCorrect="off"
                    data-focusable="true"
                    value={xtUser}
                    onChange={(e) => setXtUser(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        xtPassRef.current?.focus();
                      }
                    }}
                    placeholder="Seu usuário"
                    className="w-full px-4 py-3 rounded-[12px] bg-canvas border border-white/[0.12] text-[15px] text-ink placeholder-muted"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-ink/90 mb-1.5">Senha</label>
                  <div className="relative flex items-center gap-2">
                    <input
                      ref={xtPassRef}
                      type={showPassword ? 'text' : 'password'}
                      enterKeyHint="done"
                      data-focusable="true"
                      value={xtPass}
                      onChange={(e) => setXtPass(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          xtSubmitRef.current?.focus();
                        }
                      }}
                      placeholder="Sua senha"
                      className="w-full px-4 py-3 rounded-[12px] bg-canvas border border-white/[0.12] text-[15px] text-ink placeholder-muted"
                      required
                    />
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="tv-compact-focus w-11 h-12 rounded-[12px] bg-canvas border border-white/[0.12] text-muted hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {showPassword ? <EyeSlash size={18} weight="regular" /> : <Eye size={18} weight="regular" />}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-ink/90 mb-1.5">Nome da lista (opcional)</label>
                <input
                  type="text"
                  enterKeyHint="done"
                  data-focusable="true"
                  value={xtName}
                  onChange={(e) => setXtName(e.target.value)}
                  placeholder="Ex.: TV da Sala"
                  className="w-full px-4 py-3 rounded-[12px] bg-canvas border border-white/[0.12] text-[15px] text-ink placeholder-muted"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="inline-flex items-center gap-2 text-xs text-accent font-medium">
                  <CheckCircle size={16} weight="fill" className="shrink-0" />
                  <span>
                    {isNativeAndroidApp()
                      ? 'Conexão direta Android TV'
                      : xtProxy
                        ? 'Proxy HTTPS/CORS ativo'
                        : 'Conexão direta'}
                  </span>
                </div>
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="tv-compact-focus px-3 py-1.5 rounded-[8px] text-xs font-semibold text-muted hover:text-ink hover:bg-elevated cursor-pointer"
                >
                  {showAdvanced ? 'Ocultar avançado' : 'Opções avançadas'}
                </button>
              </div>

              {showAdvanced && (
                <div className="p-4 rounded-[12px] bg-canvas border border-white/[0.08] space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-muted">Formato ao vivo</span>
                    <div className="flex gap-2">
                      {(['m3u8', 'ts'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          data-focusable="true"
                          onClick={() => setXtFormat(fmt)}
                          className={`tv-compact-focus px-3.5 py-1.5 rounded-[8px] text-xs font-semibold border cursor-pointer ${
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
                    <label className="block text-xs text-muted mb-1">CORS Proxy URL (apenas Web)</label>
                    <input
                      type="text"
                      data-focusable="true"
                      value={xtProxy}
                      onChange={(e) => setXtProxy(e.target.value)}
                      placeholder="https://seu-proxy.workers.dev/?url={url}"
                      className="w-full px-3.5 py-2.5 rounded-[10px] bg-surface border border-white/10 text-xs text-ink"
                    />
                    <p className="text-[11px] text-muted mt-1.5 flex items-start gap-1.5">
                      <Info size={14} weight="regular" className="shrink-0 mt-0.5 text-accent" />
                      <span>Suas credenciais ficam salvas exclusivamente neste dispositivo.</span>
                    </p>
                  </div>
                </div>
              )}

              {requireTermsCheckbox && (
                <label className="flex items-start gap-2.5 p-3 rounded-[10px] bg-canvas/70 border border-white/[0.08] text-xs text-muted cursor-pointer">
                  <input
                    type="checkbox"
                    data-focusable="true"
                    checked={termsChecked}
                    onChange={(e) => setTermsChecked(e.target.checked)}
                    className="mt-0.5 accent-accent shrink-0 cursor-pointer"
                  />
                  <span className="leading-relaxed">
                    Aceito os{' '}
                    <a
                      href={`${VISTUNO_SITE_URL}/termos`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-ink underline underline-offset-2 hover:text-accent"
                    >
                      Termos de Uso
                    </a>{' '}
                    e a{' '}
                    <a
                      href={`${VISTUNO_SITE_URL}/privacidade`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-ink underline underline-offset-2 hover:text-accent"
                    >
                      Política de Privacidade
                    </a>
                    .
                  </span>
                </label>
              )}

              <div className="pt-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
                {!isEditing && (
                  <button
                    type="button"
                    data-focusable="true"
                    disabled={busy}
                    onClick={handleDemo}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-[12px] bg-elevated hover:bg-canvas border border-white/[0.10] text-ink text-sm font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    <Sparkle size={16} weight="fill" className="text-accent" />
                    Testar Demonstração
                  </button>
                )}
                <button
                  ref={xtSubmitRef}
                  type="submit"
                  data-focusable="true"
                  disabled={busy}
                  className="vistuno-btn-primary inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-[12px] bg-accent text-accent-fg text-[15px] font-bold disabled:opacity-60 cursor-pointer"
                >
                  {busy ? <CircleNotch size={17} weight="bold" className="animate-spin" /> : <Play size={17} weight="fill" />}
                  {busy ? (isEditing ? 'Salvando...' : 'Conectando...') : isEditing ? 'Salvar Alterações' : 'Conectar e Carregar'}
                </button>
              </div>
            </form>
          )}

          {tab === 'm3u' && (
            <form onSubmit={handleSubmitM3u} className="space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-ink/90 mb-1.5">URL da playlist (.m3u / .m3u8)</label>
                <div className="relative">
                  <Globe size={18} weight="regular" className="text-muted absolute left-3.5 top-3.5 pointer-events-none" />
                  <input
                    type="text"
                    inputMode="url"
                    autoCapitalize="none"
                    data-focusable="true"
                    value={m3uUrl}
                    onChange={(e) => setM3uUrl(e.target.value)}
                    placeholder="https://exemplo.com/lista.m3u8"
                    className="w-full pl-11 pr-4 py-3 rounded-[12px] bg-canvas border border-white/[0.12] text-[15px] text-ink placeholder-muted"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-ink/90 mb-1.5">Nome da lista</label>
                <input
                  type="text"
                  data-focusable="true"
                  value={m3uName}
                  onChange={(e) => setM3uName(e.target.value)}
                  placeholder="Ex.: Canais Abertos"
                  className="w-full px-4 py-3 rounded-[12px] bg-canvas border border-white/[0.12] text-[15px] text-ink"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => m3uFileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center p-4 rounded-[12px] border border-dashed border-white/15 bg-canvas hover:border-accent cursor-pointer transition-colors text-center"
                >
                  <UploadSimple size={20} weight="regular" className="text-accent mb-1.5" />
                  <span className="text-xs font-semibold text-ink truncate max-w-full">
                    {m3uFileName || 'Selecionar arquivo .M3U'}
                  </span>
                  <span className="text-[11px] text-muted mt-0.5">Máximo 25 MB</span>
                </button>
                <input
                  ref={m3uFileInputRef}
                  type="file"
                  accept=".m3u,.m3u8,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileRead(f, 'm3u');
                  }}
                />

                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => epgFileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center p-4 rounded-[12px] border border-dashed border-white/15 bg-canvas hover:border-accent cursor-pointer transition-colors text-center"
                >
                  <FileText size={20} weight="regular" className="text-muted mb-1.5" />
                  <span className="text-xs font-semibold text-ink truncate max-w-full">
                    {epgFileName || 'EPG XMLTV local (opcional)'}
                  </span>
                  <span className="text-[11px] text-muted mt-0.5">Arquivo .xml de programação</span>
                </button>
                <input
                  ref={epgFileInputRef}
                  type="file"
                  accept=".xml"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileRead(f, 'epg');
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1.5">URL do EPG XMLTV (opcional)</label>
                  <input
                    type="text"
                    data-focusable="true"
                    value={m3uEpgUrl}
                    onChange={(e) => setM3uEpgUrl(e.target.value)}
                    placeholder="https://exemplo.com/epg.xml"
                    className="w-full px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/[0.12] text-xs text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1.5">CORS Proxy (opcional)</label>
                  <input
                    type="text"
                    data-focusable="true"
                    value={m3uProxy}
                    onChange={(e) => setM3uProxy(e.target.value)}
                    placeholder="https://proxy.exemplo/?url={url}"
                    className="w-full px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/[0.12] text-xs text-ink"
                  />
                </div>
              </div>

              {requireTermsCheckbox && (
                <label className="flex items-start gap-2.5 p-3 rounded-[10px] bg-canvas/70 border border-white/[0.08] text-xs text-muted cursor-pointer">
                  <input
                    type="checkbox"
                    data-focusable="true"
                    checked={termsChecked}
                    onChange={(e) => setTermsChecked(e.target.checked)}
                    className="mt-0.5 accent-accent shrink-0 cursor-pointer"
                  />
                  <span className="leading-relaxed">
                    Aceito os{' '}
                    <a
                      href={`${VISTUNO_SITE_URL}/termos`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-ink underline underline-offset-2 hover:text-accent"
                    >
                      Termos de Uso
                    </a>{' '}
                    e a{' '}
                    <a
                      href={`${VISTUNO_SITE_URL}/privacidade`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-ink underline underline-offset-2 hover:text-accent"
                    >
                      Política de Privacidade
                    </a>
                    .
                  </span>
                </label>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  data-focusable="true"
                  disabled={busy}
                  className="vistuno-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-[12px] bg-accent text-accent-fg text-[15px] font-bold disabled:opacity-60 cursor-pointer"
                >
                  {busy ? <CircleNotch size={17} weight="bold" className="animate-spin" /> : <Play size={17} weight="fill" />}
                  {busy ? (isEditing ? 'Salvando...' : 'Importando...') : isEditing ? 'Salvar Alterações' : 'Importar Lista'}
                </button>
              </div>
            </form>
          )}

          {tab === 'demo' && (
            <div className="space-y-5">
              {isEditing ? (
                <div>
                  <label className="block text-[13px] font-semibold text-ink/90 mb-1.5">Nome da lista</label>
                  <input
                    type="text"
                    data-focusable="true"
                    value={demoName}
                    onChange={(e) => setDemoName(e.target.value)}
                    className="w-full px-4 py-3 rounded-[12px] bg-canvas border border-white/[0.12] text-[15px] text-ink"
                  />
                </div>
              ) : (
                <div className="p-5 rounded-[14px] bg-canvas border border-white/[0.08] space-y-2.5">
                  <h2 className="font-display text-lg font-bold text-ink">
                    TV Aberta Brasil + Catálogo Público
                  </h2>
                  <p className="text-sm text-muted leading-relaxed">
                    Teste toda a navegação na TV com canais abertos brasileiros (via iptv-com/iptv) e filmes/séries de demonstração livres sem precisar digitar nenhuma credencial agora.
                  </p>
                </div>
              )}

              {requireTermsCheckbox && (
                <label className="flex items-start gap-2.5 p-3 rounded-[10px] bg-canvas/70 border border-white/[0.08] text-xs text-muted cursor-pointer">
                  <input
                    type="checkbox"
                    data-focusable="true"
                    checked={termsChecked}
                    onChange={(e) => setTermsChecked(e.target.checked)}
                    className="mt-0.5 accent-accent shrink-0 cursor-pointer"
                  />
                  <span className="leading-relaxed">
                    Aceito os{' '}
                    <a
                      href={`${VISTUNO_SITE_URL}/termos`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-ink underline underline-offset-2 hover:text-accent"
                    >
                      Termos de Uso
                    </a>{' '}
                    e a{' '}
                    <a
                      href={`${VISTUNO_SITE_URL}/privacidade`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-ink underline underline-offset-2 hover:text-accent"
                    >
                      Política de Privacidade
                    </a>
                    .
                  </span>
                </label>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  data-focusable="true"
                  onClick={handleDemo}
                  disabled={busy}
                  className="vistuno-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-[12px] bg-accent text-accent-fg text-[15px] font-bold disabled:opacity-60 cursor-pointer"
                >
                  {busy ? <CircleNotch size={17} weight="bold" className="animate-spin" /> : <Play size={17} weight="fill" />}
                  {isEditing ? 'Salvar Nome' : 'Iniciar Demonstração'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (isWelcome) {
    return (
      <div className="fixed inset-0 w-full h-full flex items-end sm:items-center justify-center sm:p-6 bg-canvas overflow-y-auto">
        {content}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-4xl flex justify-center">
        {content}
      </div>
    </div>
  );
};
