import React, { useRef, useState } from 'react';
import {
  Check,
  LockSimple,
  PencilSimple,
  Plus,
  Smiley,
  Trash,
  UploadSimple,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import { MAX_PROFILES, type UserProfile } from '../types/media';
import { AVATAR_CATALOG } from '../data/avatars';
import { ProfileAvatar } from './ProfileAvatar';
import { VistunoLogo } from './VistunoLogo';

interface ProfileSelectorOverlayProps {
  profiles: UserProfile[];
  activeProfileId: string;
  canDismiss: boolean;
  onSelectProfile: (profile: UserProfile) => void;
  onCreateProfile: (draft: Omit<UserProfile, 'id' | 'createdAt'>) => void;
  onUpdateProfile: (profileId: string, patch: Partial<Omit<UserProfile, 'id' | 'createdAt'>>) => void;
  onDeleteProfile: (profileId: string) => void;
  onClose?: () => void;
}

/**
 * Downscales an optional uploaded character PNG/WebP to 256x256 square so
 * localStorage stays fast and tiny while letting the user preview Nano Banana renders immediately.
 */
function resizeAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagem inválida.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas indisponível.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/webp', 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const ProfileSelectorOverlay: React.FC<ProfileSelectorOverlayProps> = ({
  profiles,
  activeProfileId,
  canDismiss,
  onSelectProfile,
  onCreateProfile,
  onUpdateProfile,
  onDeleteProfile,
  onClose,
}) => {
  const [manageMode, setManageMode] = useState(false);
  const [editing, setEditing] = useState<'create' | UserProfile | null>(null);

  // Editor fields
  const [nameInput, setNameInput] = useState('');
  const [avatarId, setAvatarId] = useState('avatar-01');
  const [customAvatarDataUrl, setCustomAvatarDataUrl] = useState<string | undefined>(undefined);
  const [isKids, setIsKids] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openCreateEditor = () => {
    if (profiles.length >= MAX_PROFILES) return;
    const usedIds = new Set(profiles.map((p) => p.avatarId));
    const suggested = AVATAR_CATALOG.find((a) => !usedIds.has(a.id)) || AVATAR_CATALOG[0];
    setEditing('create');
    setNameInput('');
    setAvatarId(suggested.id);
    setCustomAvatarDataUrl(undefined);
    setIsKids(false);
    setPinInput('');
    setConfirmDelete(false);
    setUploadError(null);
  };

  const openEditEditor = (prof: UserProfile) => {
    setEditing(prof);
    setNameInput(prof.name);
    setAvatarId(prof.avatarId || 'avatar-01');
    setCustomAvatarDataUrl(prof.customAvatarDataUrl);
    setIsKids(prof.isKids);
    setPinInput(prof.pin || '');
    setConfirmDelete(false);
    setUploadError(null);
  };

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    try {
      const dataUrl = await resizeAvatarFile(file);
      setCustomAvatarDataUrl(dataUrl);
    } catch {
      setUploadError('Não foi possível carregar essa imagem. Use PNG, JPG ou WEBP.');
    }
  };

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    if (!cleanName) return;
    const cleanPin = pinInput.replace(/\D/g, '').slice(0, 4);
    const finalPin = cleanPin.length === 4 ? cleanPin : undefined;

    if (editing === 'create') {
      onCreateProfile({
        name: cleanName,
        avatarId,
        customAvatarDataUrl,
        isKids,
        pin: finalPin,
      });
    } else if (editing) {
      onUpdateProfile(editing.id, {
        name: cleanName,
        avatarId,
        customAvatarDataUrl,
        isKids,
        pin: finalPin,
      });
    }
    setEditing(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-canvas text-ink flex flex-col overflow-y-auto pt-safe pb-safe">
      {/* Top Bar */}
      <header className="shrink-0 px-5 sm:px-10 py-5 flex items-center justify-between gap-4">
        <VistunoLogo size="md" />
        {canDismiss && onClose && !editing && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar seletor de perfis"
            className="w-10 h-10 rounded-[8px] bg-surface hover:bg-elevated border border-white/10 text-ink flex items-center justify-center cursor-pointer transition"
          >
            <X size={18} weight="bold" />
          </button>
        )}
      </header>

      {/* Main Centered Stage */}
      <div className="flex-1 flex flex-col items-center justify-center px-5 py-6 sm:py-10">
        {!editing ? (
          <div className="w-full max-w-3xl text-center space-y-8">
            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-4xl font-bold text-ink tracking-tight">
                {manageMode ? 'Gerenciar perfis' : 'Quem está assistindo?'}
              </h1>
              <p className="text-xs sm:text-sm text-muted max-w-lg mx-auto">
                Cada perfil mantém sua própria lista, histórico, tema e preferências isoladas ({profiles.length} de {MAX_PROFILES} perfis).
              </p>
            </div>

            {/* Netflix-style Centered Profile Row — Single crisp avatar-only focus/hover lift, zero double border */}
            <div className="flex flex-wrap items-start justify-center gap-6 sm:gap-9">
              {profiles.map((prof) => {
                const isActive = prof.id === activeProfileId;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => {
                      if (manageMode) {
                        openEditEditor(prof);
                      } else {
                        onSelectProfile(prof);
                      }
                    }}
                    className="group flex flex-col items-center gap-3 w-28 sm:w-36 cursor-pointer focus:outline-none"
                  >
                    <div
                      className={`relative rounded-[16px] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06] group-focus-visible:scale-[1.06] group-active:scale-[0.97] group-hover:shadow-[0_18px_40px_rgba(0,0,0,0.68)] group-focus-visible:shadow-[0_18px_40px_rgba(0,0,0,0.68)] ${
                        isActive && !manageMode
                          ? 'ring-2 ring-accent/70 ring-offset-[3px] ring-offset-canvas group-hover:ring-[3px] group-hover:ring-accent group-focus-visible:ring-[3px] group-focus-visible:ring-accent'
                          : 'ring-1 ring-white/10 group-hover:ring-[3px] group-hover:ring-accent group-hover:ring-offset-[3px] group-hover:ring-offset-canvas group-focus-visible:ring-[3px] group-focus-visible:ring-accent group-focus-visible:ring-offset-[3px] group-focus-visible:ring-offset-canvas'
                      }`}
                    >
                      <ProfileAvatar
                        avatarId={prof.avatarId}
                        customImageUrl={prof.customAvatarDataUrl}
                        name={prof.name}
                        size="xl"
                        showSlotHint={true}
                        className="border-0 rounded-[16px]"
                      />

                      {prof.isKids && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[5px] bg-accent text-accent-fg text-[10px] font-extrabold tracking-wider uppercase shadow">
                          KIDS
                        </span>
                      )}

                      {prof.pin && !manageMode && (
                        <span
                          title="Protegido por PIN"
                          className="absolute bottom-2 right-2 w-6 h-6 rounded-full bg-black/75 border border-white/20 text-white flex items-center justify-center"
                        >
                          <LockSimple size={12} weight="fill" />
                        </span>
                      )}

                      {manageMode && (
                        <div className="absolute inset-0 rounded-[16px] bg-black/55 flex items-center justify-center">
                          <span className="w-10 h-10 rounded-full bg-surface/90 border border-white/25 text-ink flex items-center justify-center transition group-hover:scale-110">
                            <PencilSimple size={18} weight="bold" />
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="w-full text-center space-y-1">
                      <p
                        className={`font-display text-sm sm:text-base font-semibold truncate transition-colors ${
                          isActive && !manageMode
                            ? 'text-ink'
                            : 'text-muted group-hover:text-ink group-focus-visible:text-ink'
                        }`}
                      >
                        {prof.name}
                      </p>
                      {isActive && !manageMode && (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-accent/15 text-[10px] font-bold text-accent uppercase tracking-wider">
                          <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                          Ativo
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}

              {/* Add Profile Slot (up to MAX_PROFILES = 3) */}
              {profiles.length < MAX_PROFILES && (
                <button
                  type="button"
                  onClick={openCreateEditor}
                  className="group flex flex-col items-center gap-3 w-28 sm:w-36 cursor-pointer focus:outline-none"
                >
                  <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-[16px] bg-surface group-hover:bg-elevated group-focus-visible:bg-elevated border-2 border-dashed border-white/20 group-hover:border-accent group-focus-visible:border-accent flex flex-col items-center justify-center gap-2 text-muted group-hover:text-accent group-focus-visible:text-accent transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06] group-focus-visible:scale-[1.06] group-active:scale-[0.97]">
                    <Plus size={34} weight="bold" />
                  </div>
                  <p className="font-display text-sm sm:text-base font-medium text-muted group-hover:text-ink group-focus-visible:text-ink transition-colors">
                    Adicionar perfil
                  </p>
                </button>
              )}
            </div>

            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setManageMode((v) => !v)}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-[8px] border text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  manageMode
                    ? 'bg-accent text-accent-fg border-transparent font-bold'
                    : 'bg-surface hover:bg-elevated border-white/15 text-ink'
                }`}
              >
                {manageMode ? (
                  <>
                    <Check size={16} weight="bold" />
                    Concluir
                  </>
                ) : (
                  <>
                    <UsersThree size={17} weight="regular" />
                    Gerenciar perfis
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          /* CREATE / EDIT PROFILE FORM */
          <form
            onSubmit={handleSaveEditor}
            className="w-full max-w-2xl rounded-[14px] bg-surface border border-white/10 p-5 sm:p-7 space-y-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-ink">
                  {editing === 'create' ? 'Novo Perfil' : `Editar Perfil: ${editing.name}`}
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Histórico, favoritos, buscas, tema e preferências ficam salvos exclusivamente neste perfil.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="w-9 h-9 rounded-[8px] bg-elevated text-ink flex items-center justify-center cursor-pointer"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            {/* Top Identity Row */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
              <div className="flex flex-col items-center gap-2 shrink-0">
                <ProfileAvatar
                  avatarId={avatarId}
                  customImageUrl={customAvatarDataUrl}
                  name={nameInput || 'Perfil'}
                  size="lg"
                  showSlotHint={true}
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadAvatar}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-elevated hover:bg-elevated/80 border border-white/10 text-[11px] font-medium text-ink cursor-pointer"
                >
                  <UploadSimple size={13} weight="bold" />
                  Importar PNG
                </button>
                {customAvatarDataUrl && (
                  <button
                    type="button"
                    onClick={() => setCustomAvatarDataUrl(undefined)}
                    className="text-[10px] text-live hover:underline cursor-pointer"
                  >
                    Remover imagem local
                  </button>
                )}
              </div>

              <div className="flex-1 w-full space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1.5">Nome do perfil</label>
                  <input
                    type="text"
                    required
                    maxLength={24}
                    autoFocus
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Ex.: Casa, Sala, Crianças..."
                    className="w-full px-3.5 py-2.5 rounded-[8px] bg-canvas border border-white/10 text-sm text-ink placeholder-muted"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-start justify-between gap-2.5 p-3 rounded-[8px] bg-canvas border border-white/10 cursor-pointer">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
                        <Smiley size={14} weight="fill" className="text-accent" />
                        Perfil Infantil (Kids)
                      </p>
                      <p className="text-[11px] text-muted mt-0.5">Abre direto no VISTUNO KIDS.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={isKids}
                      onChange={(e) => setIsKids(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-accent shrink-0"
                    />
                  </label>

                  <div className="p-3 rounded-[8px] bg-canvas border border-white/10">
                    <label className="block text-xs font-semibold text-ink mb-1">PIN de entrada (opcional)</label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="4 dígitos (vazio = livre)"
                      className="w-full px-2.5 py-1 rounded-[6px] bg-surface border border-white/10 text-xs text-ink placeholder-muted tabular-nums"
                    />
                  </div>
                </div>

                {uploadError && <p className="text-xs text-live">{uploadError}</p>}
              </div>
            </div>

            {/* 10 Character Slots Grid */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink">
                  Escolha o personagem (10 variações)
                </p>
                <span className="text-[11px] text-muted">
                  Arquivos em <code className="text-ink">public/avatars/avatar-01..10.png</code>
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2.5">
                {AVATAR_CATALOG.map((av) => {
                  const selected = !customAvatarDataUrl && avatarId === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => {
                        setAvatarId(av.id);
                        setCustomAvatarDataUrl(undefined);
                      }}
                      className={`flex flex-col items-center gap-1.5 p-2 rounded-[10px] border transition cursor-pointer ${
                        selected
                          ? 'bg-elevated border-accent'
                          : 'bg-canvas border-white/10 hover:bg-elevated'
                      }`}
                    >
                      <ProfileAvatar avatarId={av.id} size="md" showSlotHint={true} />
                      <div className="w-full text-center min-w-0">
                        <p className="text-[11px] font-semibold text-ink truncate">{av.name}</p>
                        <p className="text-[9px] text-muted truncate">{av.archetype}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              {editing !== 'create' && profiles.length > 1 ? (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteProfile(editing.id);
                        setEditing(null);
                      }}
                      className="px-3.5 py-2 rounded-[8px] bg-live text-white text-xs font-bold cursor-pointer"
                    >
                      Confirmar exclusão
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-2 rounded-[8px] bg-elevated text-ink text-xs cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-transparent hover:bg-live/15 border border-white/10 text-xs font-semibold text-live cursor-pointer"
                  >
                    <Trash size={14} weight="regular" />
                    Excluir perfil e cache
                  </button>
                )
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2.5 rounded-[8px] bg-elevated border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!nameInput.trim()}
                  className="px-5 py-2.5 rounded-[8px] bg-accent text-accent-fg text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  {editing === 'create' ? 'Criar Perfil' : 'Salvar Alterações'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
