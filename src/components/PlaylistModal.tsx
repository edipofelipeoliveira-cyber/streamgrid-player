import React, { useState } from 'react';
import {
  FileText,
  Globe,
  Info,
  KeyRound,
  Loader2,
  Play,
  Server,
  Sparkles,
  Tv,
  Upload,
  X,
} from 'lucide-react';
import type { M3uConfig, PlaylistType, XtreamConfig } from '../types/media';

interface PlaylistModalProps {
  isWelcome?: boolean;
  onClose?: () => void;
  onAddXtream: (name: string, config: XtreamConfig) => Promise<void>;
  onAddM3u: (name: string, config: M3uConfig) => Promise<void>;
  onLoadDemo: () => Promise<void>;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({
  isWelcome = false,
  onClose,
  onAddXtream,
  onAddM3u,
  onLoadDemo,
}) => {
  const [tab, setTab] = useState<PlaylistType>('xtream');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Xtream state
  const [xtName, setXtName] = useState('Minha Lista IPTV');
  const [xtUrl, setXtUrl] = useState('');
  const [xtUser, setXtUser] = useState('');
  const [xtPass, setXtPass] = useState('');
  const [xtProxy, setXtProxy] = useState('');
  const [xtFormat, setXtFormat] = useState<'m3u8' | 'ts'>('m3u8');

  // M3U state
  const [m3uName, setM3uName] = useState('Lista M3U');
  const [m3uUrl, setM3uUrl] = useState('');
  const [m3uEpgUrl, setM3uEpgUrl] = useState('');
  const [m3uProxy, setM3uProxy] = useState('');
  const [m3uFileName, setM3uFileName] = useState<string | undefined>(undefined);
  const [m3uRaw, setM3uRaw] = useState<string | undefined>(undefined);
  const [epgRaw, setEpgRaw] = useState<string | undefined>(undefined);
  const [epgFileName, setEpgFileName] = useState<string | undefined>(undefined);

  const handleFileRead = (file: File, target: 'm3u' | 'epg') => {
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
      await onAddXtream(xtName.trim() || 'Lista Xtream', {
        serverUrl: xtUrl.trim(),
        username: xtUser.trim(),
        password: xtPass.trim(),
        proxyUrl: xtProxy.trim() || undefined,
        streamFormat: xtFormat,
      });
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
    if (!m3uUrl.trim() && !m3uRaw) {
      setError('Informe uma URL M3U/M3U8 ou selecione um arquivo local.');
      return;
    }
    setBusy(true);
    try {
      await onAddM3u(m3uName.trim() || 'Lista M3U', {
        url: m3uUrl.trim() || undefined,
        epgUrl: m3uEpgUrl.trim() || undefined,
        proxyUrl: m3uProxy.trim() || undefined,
        fileName: m3uFileName,
        rawContent: m3uRaw,
        rawEpgContent: epgRaw,
      });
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
      await onLoadDemo();
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar demonstração.');
    } finally {
      setBusy(false);
    }
  };

  const content = (
    <div className="w-full max-w-2xl bg-[#111827] border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between bg-[#0e1422]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl accent-bg flex items-center justify-center shadow-lg">
            <Tv className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white tracking-tight">
              {isWelcome ? 'Bem-vindo ao StreamGrid' : 'Adicionar nova lista'}
            </h2>
            <p className="text-xs text-slate-400">
              Player limpo e sem anúncios — conecte sua própria lista ou teste com streams abertos.
            </p>
          </div>
        </div>
        {!isWelcome && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* 3 Mode Tabs */}
      <div className="grid grid-cols-3 gap-2 p-4 bg-[#0d1320] border-b border-white/5">
        <button
          type="button"
          onClick={() => {
            setTab('xtream');
            setError(null);
          }}
          className={`flex flex-col items-center gap-1.5 py-3 px-3 rounded-xl text-xs font-medium border transition cursor-pointer ${
            tab === 'xtream'
              ? 'accent-soft-bg accent-border text-white'
              : 'bg-white/[0.02] border-white/5 text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          <span>API Xtream Codes</span>
          <span className="text-[10px] opacity-75">URL + Usuário + Senha</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('m3u');
            setError(null);
          }}
          className={`flex flex-col items-center gap-1.5 py-3 px-3 rounded-xl text-xs font-medium border transition cursor-pointer ${
            tab === 'm3u'
              ? 'accent-soft-bg accent-border text-white'
              : 'bg-white/[0.02] border-white/5 text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Lista M3U / M3U8</span>
          <span className="text-[10px] opacity-75">URL ou Arquivo Local</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('demo');
            setError(null);
          }}
          className={`flex flex-col items-center gap-1.5 py-3 px-3 rounded-xl text-xs font-medium border transition cursor-pointer ${
            tab === 'demo'
              ? 'accent-soft-bg accent-border text-white'
              : 'bg-white/[0.02] border-white/5 text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Modo Demonstração</span>
          <span className="text-[10px] opacity-75">Streams Públicos</span>
        </button>
      </div>

      {/* Body */}
      <div className="p-6">
        {error && (
          <div className="mb-4 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs leading-relaxed">
            {error}
          </div>
        )}

        {tab === 'xtream' && (
          <form onSubmit={handleSubmitXtream} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Nome da lista</label>
              <input
                type="text"
                value={xtName}
                onChange={(e) => setXtName(e.target.value)}
                placeholder="Ex.: Minha TV Sala"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0b0f17] border border-white/10 text-sm text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">URL do Servidor</label>
              <div className="relative">
                <Server className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={xtUrl}
                  onChange={(e) => setXtUrl(e.target.value)}
                  placeholder="http://servidor.exemplo:8080"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#0b0f17] border border-white/10 text-sm text-white placeholder-slate-500"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Usuário</label>
                <input
                  type="text"
                  value={xtUser}
                  onChange={(e) => setXtUser(e.target.value)}
                  placeholder="Seu usuário"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0b0f17] border border-white/10 text-sm text-white placeholder-slate-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Senha</label>
                <input
                  type="password"
                  value={xtPass}
                  onChange={(e) => setXtPass(e.target.value)}
                  placeholder="Sua senha"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0b0f17] border border-white/10 text-sm text-white placeholder-slate-500"
                  required
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-xs accent-text hover:underline cursor-pointer"
            >
              {showAdvanced ? 'Ocultar opções avançadas' : 'Opções avançadas (Formato de stream / CORS Proxy)'}
            </button>

            {showAdvanced && (
              <div className="p-4 rounded-xl bg-[#0b0f17] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-300">Formato preferido (Ao Vivo)</span>
                  <div className="flex gap-2">
                    {(['m3u8', 'ts'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setXtFormat(fmt)}
                        className={`px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                          xtFormat === fmt
                            ? 'accent-bg border-transparent text-white'
                            : 'border-white/10 text-slate-400'
                        }`}
                      >
                        .{fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    CORS Proxy URL <span className="text-slate-500">(opcional)</span>
                  </label>
                  <input
                    type="text"
                    value={xtProxy}
                    onChange={(e) => setXtProxy(e.target.value)}
                    placeholder="https://seu-proxy.workers.dev/?url={url}"
                    className="w-full px-3 py-2 rounded-lg bg-[#111827] border border-white/10 text-xs text-white placeholder-slate-500"
                  />
                  <p className="text-[11px] text-slate-400 mt-1.5 flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sky-400" />
                    <span>
                      Suas credenciais ficam salvas apenas no seu navegador (localStorage). Em sites HTTPS, servidores HTTP sem CORS exigem um proxy próprio.
                    </span>
                  </p>
                </div>
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl accent-bg text-white text-sm font-medium hover:brightness-110 disabled:opacity-60 transition cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {busy ? 'Conectando...' : 'Conectar e Carregar'}
              </button>
            </div>
          </form>
        )}

        {tab === 'm3u' && (
          <form onSubmit={handleSubmitM3u} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Nome da lista</label>
              <input
                type="text"
                value={m3uName}
                onChange={(e) => setM3uName(e.target.value)}
                placeholder="Ex.: Canais Abertos Brasil"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0b0f17] border border-white/10 text-sm text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">URL da playlist (.m3u / .m3u8)</label>
              <div className="relative">
                <Globe className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={m3uUrl}
                  onChange={(e) => setM3uUrl(e.target.value)}
                  placeholder="https://exemplo.com/lista.m3u8"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#0b0f17] border border-white/10 text-sm text-white placeholder-slate-500"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-white/10" />
              <span className="text-[11px] uppercase tracking-wider text-slate-500">ou importe um arquivo local</span>
              <div className="flex-1 h-px bg-white/10" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col items-center justify-center p-4 rounded-xl border border-dashed border-white/15 bg-[#0b0f17] hover:border-white/30 cursor-pointer transition text-center">
                <Upload className="w-5 h-5 accent-text mb-1.5" />
                <span className="text-xs font-medium text-slate-200">
                  {m3uFileName || 'Selecionar arquivo .M3U / .M3U8'}
                </span>
                <span className="text-[10px] text-slate-500 mt-0.5">Processado localmente sem CORS</span>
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

              <label className="flex flex-col items-center justify-center p-4 rounded-xl border border-dashed border-white/15 bg-[#0b0f17] hover:border-white/30 cursor-pointer transition text-center">
                <FileText className="w-5 h-5 text-slate-400 mb-1.5" />
                <span className="text-xs font-medium text-slate-300">
                  {epgFileName || 'EPG XMLTV local (opcional)'}
                </span>
                <span className="text-[10px] text-slate-500 mt-0.5">Arquivo .xml de programação</span>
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
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  URL do EPG XMLTV <span className="text-slate-500">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={m3uEpgUrl}
                  onChange={(e) => setM3uEpgUrl(e.target.value)}
                  placeholder="https://exemplo.com/epg.xml"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#0b0f17] border border-white/10 text-xs text-white placeholder-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  CORS Proxy <span className="text-slate-500">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={m3uProxy}
                  onChange={(e) => setM3uProxy(e.target.value)}
                  placeholder="https://proxy.exemplo/?url={url}"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#0b0f17] border border-white/10 text-xs text-white placeholder-slate-500"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl accent-bg text-white text-sm font-medium hover:brightness-110 disabled:opacity-60 transition cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {busy ? 'Importando...' : 'Importar Lista'}
              </button>
            </div>
          </form>
        )}

        {tab === 'demo' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#0b0f17] border border-white/10 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-medium text-white">
                <Sparkles className="w-4 h-4 accent-text" />
                <span>Catálogo Público de Demonstração (100% Aberto)</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Teste imediatamente todos os recursos do aplicativo sem precisar configurar nenhuma conta externa:
              </p>
              <ul className="text-xs text-slate-400 space-y-1.5 pl-4 list-disc">
                <li>
                  <strong className="text-slate-200">TV ao Vivo + Grade EPG:</strong> 8 canais de teste HLS adaptativos com programação dinâmica.
                </li>
                <li>
                  <strong className="text-slate-200">Filmes com Agrupamento Inteligente:</strong> obras abertas da Blender Foundation com versões <code className="text-sky-300">[4K]</code> e <code className="text-sky-300">[L]</code> agrupadas em um único card.
                </li>
                <li>
                  <strong className="text-slate-200">Séries, Multi-Tela (até 4 canais) e Busca Inteligente:</strong> prontos para navegar por mouse ou teclado/controle remoto.
                </li>
              </ul>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleDemo}
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl accent-bg text-white text-sm font-medium hover:brightness-110 disabled:opacity-60 transition cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Iniciar Modo Demonstração
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="px-6 py-3 bg-[#0a0e16] border-t border-white/5 text-[11px] text-slate-500 flex items-center justify-between">
        <span>O StreamGrid não fornece nem comercializa listas ou conteúdo de mídia.</span>
        <span>Zero anúncios · 100% Client-Side</span>
      </div>
    </div>
  );

  if (isWelcome) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center p-4 bg-[radial-gradient(ellipse_at_top,_rgba(37,99,235,0.18),_transparent_55%),#0b0f17]">
        {content}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl">
        {content}
      </div>
    </div>
  );
};
