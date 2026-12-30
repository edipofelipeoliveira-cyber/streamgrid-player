import React, { useState } from 'react';
import {
  Check,
  HardDrives,
  LockSimple,
  PencilSimple,
  Plus,
  Smiley,
  Trash,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import { MAX_PROFILES, type UserProfile } from '../types/media';
import { AVATAR_CATALOG, getAvatarById } from '../data/avatars';
import { FEATURE_FLAGS } from '../config/featureFlags';
import { ProfileAvatar } from './ProfileAvatar';
import { VistunoLogo } from './VistunoLogo';
import { KidsSafetyNoticeModal } from './KidsSafetyNoticeModal';

interface ProfileSelectorOverlayProps {
  profiles: UserProfile[];
  activeProfileId: string;
  canDismiss: boolean;
  onSelectProfile: (profile: UserProfile) => void;
  onCreateProfile: (draft: Omit<UserProfile, 'id' | 'createdAt'>) => void;
  onUpdateProfile: (profileId: string, patch: Partial<Omit<UserProfile, 'id' | 'createdAt'>>) => void;
  onDeleteProfile: (profileId: string) => void;
  onOpenAddPlaylist?: () => void;
  onClose?: () => void;
}

export const ProfileSelectorOverlay: React.FC<ProfileSelectorOverlayProps> = ({
  profiles,
  activeProfileId,
  canDismiss,
  onSelectProfile,
  onCreateProfile,
  onUpdateProfile,
  onDeleteProfile,
  onOpenAddPlaylist,
  onClose,
}) => {
  const [manageMode, setManageMode] = useState(false);
  const [editing, setEditing] = useState<'create' | UserProfile | null>(null);

  // Editor fields
  const [nameInput, setNameInput] = useState('');
  const [avatarId, setAvatarId] = useState('avatar-01');
  const [isKids, setIsKids] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showKidsNotice, setShowKidsNotice] = useState(false);

  const openCreateEditor = () => {
    if (profiles.length >= MAX_PROFILES) return;
    const usedIds = new Set(profiles.map((p) => p.avatarId));
    const suggested = AVATAR_CATALOG.find((a) => !usedIds.has(a.id)) || AVATAR_CATALOG[0];
    setEditing('create');
    setNameInput('');
    setAvatarId(suggested.id);
    setIsKids(false);
    setPinInput('');
    setConfirmDelete(false);
  };

  const openEditEditor = (prof: UserProfile) => {
    setEditing(prof);
    setNameInput(prof.name);
    setAvatarId(prof.avatarId || 'avatar-01');
    setIsKids(prof.isKids);
    setPinInput(prof.pin || '');
    setConfirmDelete(false);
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
        isKids,
        pin: finalPin,
      });
    } else if (editing) {
      onUpdateProfile(editing.id, {
        name: cleanName,
        avatarId,
        customAvatarDataUrl: undefined,
        isKids,
        pin: finalPin,
      });
    }
    setEditing(null);
  };

  const selectedAvatarMeta = getAvatarById(avatarId);

  return (
    <div
      data-tv-scope="modal"
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-canvas text-ink flex flex-col overflow-y-auto pt-safe pb-safe"
    >
      {/* Top Bar */}
      <header className="shrink-0 px-5 sm:px-10 py-5 flex items-center justify-between gap-4">
        <VistunoLogo size="md" />
        {canDismiss && onClose && !editing && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar seletor de perfis"
            className="w-10 h-10 rounded-[10px] bg-surface hover:bg-elevated border border-white/10 text-ink flex items-center justify-center cursor-pointer transition"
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

            {/* Netflix-style Centered Profile Row — Single crisp avatar-only lift, full D-pad TV support */}
            <div className="flex flex-wrap items-start justify-center gap-6 sm:gap-9">
              {profiles.map((prof) => {
                const isActive = prof.id === activeProfileId;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    data-focusable="true"
                    data-tv-autofocus={isActive ? 'true' : undefined}
                    onClick={() => {
                      if (manageMode) {
                        openEditEditor(prof);
                      } else {
                        onSelectProfile(prof);
                      }
                    }}
                    className="tv-avatar-btn group flex flex-col items-center gap-3 w-28 sm:w-36 cursor-pointer focus:outline-none"
                  >
                    <div
                      className={`tv-avatar-frame relative rounded-[16px] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06] group-focus-visible:scale-[1.06] group-active:scale-[0.97] group-hover:shadow-[0_18px_40px_rgba(0,0,0,0.68)] group-focus-visible:shadow-[0_18px_40px_rgba(0,0,0,0.68)] ${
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
                  data-focusable="true"
                  onClick={openCreateEditor}
                  className="tv-avatar-btn group flex flex-col items-center gap-3 w-28 sm:w-36 cursor-pointer focus:outline-none"
                >
                  <div className="tv-avatar-frame w-28 h-28 sm:w-36 sm:h-36 rounded-[16px] bg-surface group-hover:bg-elevated group-focus-visible:bg-elevated border-2 border-dashed border-white/20 group-hover:border-accent group-focus-visible:border-accent flex flex-col items-center justify-center gap-2 text-muted group-hover:text-accent group-focus-visible:text-accent transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06] group-focus-visible:scale-[1.06] group-active:scale-[0.97]">
                    <Plus size={34} weight="bold" />
                  </div>
                  <p className="font-display text-sm sm:text-base font-medium text-muted group-hover:text-ink group-focus-visible:text-ink transition-colors">
                    Adicionar perfil
                  </p>
                </button>
              )}
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-focusable="true"
                onClick={() => setManageMode((v) => !v)}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] border text-xs sm:text-sm font-semibold transition cursor-pointer ${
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

              {manageMode && onOpenAddPlaylist && (
                <button
                  type="button"
                  data-focusable="true"
                  onClick={onOpenAddPlaylist}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-surface hover:bg-elevated border border-white/15 text-xs sm:text-sm font-semibold text-ink transition cursor-pointer"
                >
                  <HardDrives size={17} weight="regular" className="text-accent" />
                  Adicionar nova lista
                </button>
              )}
            </div>
          </div>
        ) : (
          /* TV-FIRST CREATE / EDIT PROFILE MODAL */
          <form
            onSubmit={handleSaveEditor}
            className="w-full max-w-2xl rounded-[16px] bg-surface border border-white/10 p-5 sm:p-7 space-y-6 shadow-2xl"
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
                aria-label="Fechar"
                className="w-9 h-9 rounded-[10px] bg-elevated hover:bg-elevated/80 text-ink flex items-center justify-center cursor-pointer transition"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            {/* Top Identity Row — Clean TV Preview + Controls */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
              <div className="flex flex-col items-center gap-2 shrink-0">
                <div className="rounded-[16px] ring-2 ring-accent/70 ring-offset-2 ring-offset-surface">
                  <ProfileAvatar
                    avatarId={avatarId}
                    name={nameInput || selectedAvatarMeta.name}
                    size="lg"
                    className="border-0 rounded-[16px] w-24 h-24"
                  />
                </div>
                <div className="text-center">
                  <p className="text-xs font-bold text-ink">{selectedAvatarMeta.name}</p>
                  <p className="text-[10px] text-muted">{selectedAvatarMeta.archetype}</p>
                </div>
              </div>

              <div className="flex-1 w-full space-y-3">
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
                    className="w-full px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/10 text-sm text-ink placeholder-muted"
                  />
                </div>

                {/* TV-friendly Kids Toggle Switch (shown only when FEATURE_FLAGS.kids is enabled) */}
                {FEATURE_FLAGS.kids && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isKids}
                    data-focusable="true"
                    onClick={() => {
                      if (!isKids) {
                        setShowKidsNotice(true);
                      } else {
                        setIsKids(false);
                      }
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[10px] bg-canvas hover:bg-elevated border border-white/10 text-left transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
                        <Smiley size={15} weight="fill" className="text-accent" />
                        Perfil Infantil (Kids)
                      </p>
                      <p className="text-[11px] text-muted mt-0.5">Abre direto no ambiente seguro VISTUNO KIDS.</p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`relative w-10 h-5 rounded-full shrink-0 transition-colors ${
                        isKids ? 'bg-accent' : 'bg-surface border border-white/15'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full transition-transform shadow ${
                          isKids ? 'translate-x-5 bg-accent-fg' : 'translate-x-0 bg-muted'
                        }`}
                      />
                    </span>
                  </button>
                )}

                {/* Optional 4-digit PIN */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/10">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">PIN de entrada (opcional)</p>
                    <p className="text-[11px] text-muted">Deixe vazio para entrar sem senha.</p>
                  </div>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="4 dígitos"
                    className="w-full sm:w-28 px-3 py-1.5 rounded-[8px] bg-surface border border-white/10 text-xs text-ink placeholder-muted tabular-nums text-center tracking-[0.2em]"
                  />
                </div>

                {/* Add / Manage IPTV Playlists inside Profile Editor */}
                {onOpenAddPlaylist && (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={onOpenAddPlaylist}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[10px] bg-canvas hover:bg-elevated border border-white/10 text-left transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
                        <HardDrives size={15} weight="regular" className="text-accent" />
                        Adicionar nova lista IPTV
                      </p>
                      <p className="text-[11px] text-muted mt-0.5">
                        Conecte Xtream Codes ou M3U para este perfil.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-[7px] bg-accent/15 text-accent text-[11px] font-bold shrink-0">
                      + Lista
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* 10 Character Portraits Grid — Clean, Large & TV D-Pad Friendly */}
            <div className="space-y-3">
              <p className="text-xs font-semibold text-ink">Escolha o personagem</p>

              <div className="grid grid-cols-5 gap-3.5 sm:gap-4 pt-1">
                {AVATAR_CATALOG.map((av) => {
                  const selected = avatarId === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      data-focusable="true"
                      onClick={() => setAvatarId(av.id)}
                      className="tv-avatar-btn group flex flex-col items-center gap-2.5 cursor-pointer focus:outline-none"
                    >
                      <div
                        className={`tv-avatar-frame relative w-full aspect-square rounded-[12px] overflow-hidden transition-transform duration-120 group-hover:scale-[1.03] group-focus-visible:scale-[1.03] ${
                          selected
                            ? 'ring-[2.5px] ring-accent ring-offset-2 ring-offset-surface'
                            : 'ring-1 ring-white/10 group-hover:ring-2 group-hover:ring-accent/80 group-focus-visible:ring-2 group-focus-visible:ring-accent'
                        }`}
                      >
                        <ProfileAvatar
                          avatarId={av.id}
                          name={av.name}
                          size="lg"
                          className="w-full h-full border-0 rounded-[12px]"
                        />
                        {selected && (
                          <span className="absolute bottom-1.5 right-1.5 w-5 h-5 rounded-full bg-accent text-accent-fg flex items-center justify-center shadow">
                            <Check size={11} weight="bold" />
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[11px] font-semibold truncate w-full text-center transition-colors ${
                          selected ? 'text-accent' : 'text-muted group-hover:text-ink group-focus-visible:text-ink'
                        }`}
                      >
                        {av.name}
                      </span>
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
                      data-focusable="true"
                      onClick={() => {
                        onDeleteProfile(editing.id);
                        setEditing(null);
                      }}
                      className="px-3.5 py-2 rounded-[10px] bg-live text-white text-xs font-bold cursor-pointer"
                    >
                      Confirmar exclusão
                    </button>
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-2 rounded-[10px] bg-elevated text-ink text-xs cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-transparent hover:bg-live/15 border border-white/10 text-xs font-semibold text-live cursor-pointer"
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
                  data-focusable="true"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2.5 rounded-[10px] bg-elevated border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  data-focusable="true"
                  disabled={!nameInput.trim()}
                  className="px-5 py-2.5 rounded-[10px] bg-accent text-accent-fg text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  {editing === 'create' ? 'Criar Perfil' : 'Salvar Alterações'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {showKidsNotice && (
        <KidsSafetyNoticeModal
          context="create_profile"
          onConfirm={() => {
            setShowKidsNotice(false);
            setIsKids(true);
          }}
          onCancel={() => setShowKidsNotice(false)}
        />
      )}
    </div>
  );
};
