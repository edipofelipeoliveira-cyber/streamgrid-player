import React, { useState } from 'react';
import { Check, FolderOpen, ShieldCheck, ShieldStar, Sparkle, WarningCircle } from '@phosphor-icons/react';
import { VistunoKidsLogo } from './VistunoKidsLogo';
import {
  KIDS_FILTER_LEVEL_META,
  loadKidsFilterLevel,
  saveKidsFilterLevel,
  type KidsFilterLevel,
} from '../config/kidsThemeAssets';

interface KidsSafetyNoticeModalProps {
  context: 'create_profile' | 'enter_kids' | 'change_filter';
  currentLevel?: KidsFilterLevel;
  countsByLevel?: Record<KidsFilterLevel, number>;
  customFoldersCount?: number;
  onConfirm: (selectedLevel: KidsFilterLevel) => void;
  onOpenFolders?: () => void;
  onCancel?: () => void;
}

const LEVELS: KidsFilterLevel[] = ['rigoroso', 'moderado', 'leve'];

/**
 * Mandatory Parental Agreement & 3-Level Kids Filter selector.
 * Displayed EVERY time VISTUNO KIDS is opened (no cookie skip) so parents always
 * acknowledge that VISTUNO is strictly a media player and external IPTV lists do not
 * carry official age classification ratings.
 */
export const KidsSafetyNoticeModal: React.FC<KidsSafetyNoticeModalProps> = ({
  context,
  currentLevel,
  countsByLevel,
  customFoldersCount = 0,
  onConfirm,
  onOpenFolders,
  onCancel,
}) => {
  const [selectedLevel, setSelectedLevel] = useState<KidsFilterLevel>(
    () => currentLevel || loadKidsFilterLevel()
  );

  const handleConfirm = () => {
    saveKidsFilterLevel(selectedLevel);
    onConfirm(selectedLevel);
  };

  const renderLevelIcon = (level: KidsFilterLevel) => {
    if (level === 'rigoroso') return <ShieldCheck size={20} weight="fill" />;
    if (level === 'moderado') return <ShieldStar size={20} weight="fill" />;
    return <Sparkle size={20} weight="fill" />;
  };

  return (
    <div
      data-tv-scope="modal"
      className="fixed inset-0 z-[70] bg-black/84 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kids-notice-title"
    >
      <div
        className="w-full max-w-2xl rounded-[26px] border-2 shadow-[0_28px_80px_rgba(0,0,0,0.78)] overflow-hidden text-white my-auto"
        style={{
          background: 'var(--kids-surface, #141e4d)',
          borderColor: 'var(--kids-border, rgba(130,206,255,0.32))',
        }}
      >
        <div className="p-5 sm:p-7 space-y-5">
          {/* Header with official 3D VISTUNO KIDS emblem */}
          <div className="flex flex-col items-center text-center gap-2">
            <VistunoKidsLogo size="md" />
            <h2
              id="kids-notice-title"
              className="font-display text-lg sm:text-2xl font-extrabold text-white leading-snug"
            >
              {context === 'change_filter'
                ? 'Ajustar nível do filtro infantil'
                : 'Aviso aos Pais e Escolha do Filtro Kids'}
            </h2>
          </div>

          {/* Mandatory Player-Only Responsibility Disclaimer (ALWAYS displayed!) */}
          <div className="rounded-[16px] bg-amber-400/[0.12] border border-amber-300/35 p-4 flex items-start gap-3 text-left">
            <WarningCircle size={22} weight="fill" className="text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-1.5 text-xs sm:text-[13px] text-white/90 leading-relaxed">
              <p className="font-bold text-amber-200">
                O VISTUNO é exclusivamente um reprodutor de mídia (player)
              </p>
              <p className="text-white/80">
                O aplicativo <strong className="text-white">não fornece, hospeda nem classifica</strong> os
                canais, filmes ou séries da sua lista. Como listas externas normalmente{' '}
                <strong className="text-white">não trazem classificação indicativa oficial</strong>, nossas
                barreiras automáticas reduzem riscos, mas{' '}
                <strong className="text-white">não substituem a supervisão dos pais ou responsáveis</strong>.
                Você também pode escolher manualmente quais pastas aparecem no Kids.
              </p>
            </div>
          </div>

          {/* 3-Level Visual Selector Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {LEVELS.map((lvl) => {
              const meta = KIDS_FILTER_LEVEL_META[lvl];
              const active = selectedLevel === lvl;
              const liveCount = countsByLevel?.[lvl];
              return (
                <button
                  key={lvl}
                  type="button"
                  data-focusable="true"
                  onClick={() => setSelectedLevel(lvl)}
                  className={`kids-nav-btn text-left rounded-[18px] p-4 border-2 transition flex flex-col justify-between gap-3 cursor-pointer ${
                    active
                      ? 'bg-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.35)]'
                      : 'bg-black/25 border-white/10 hover:bg-white/[0.06]'
                  }`}
                  style={{
                    borderColor: active ? meta.badgeColor : undefined,
                  }}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${meta.badgeColor}24`,
                          color: meta.badgeColor,
                        }}
                      >
                        {renderLevelIcon(lvl)}
                      </span>
                      {active && (
                        <span
                          className="w-6 h-6 rounded-full flex items-center justify-center text-[#071426]"
                          style={{ backgroundColor: meta.badgeColor }}
                        >
                          <Check size={14} weight="bold" />
                        </span>
                      )}
                    </div>

                    <div>
                      <p className="font-display text-base font-extrabold text-white">{meta.label}</p>
                      <p
                        className="text-[11px] font-bold mt-0.5"
                        style={{ color: meta.badgeColor }}
                      >
                        {meta.ageHint}
                      </p>
                    </div>

                    <p className="text-[11.5px] text-white/75 leading-relaxed">{meta.summary}</p>
                  </div>

                  {typeof liveCount === 'number' && (
                    <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] font-semibold">
                      <span className="text-white/55">Na sua lista:</span>
                      <span
                        className="px-2 py-0.5 rounded-full font-mono-meta font-bold"
                        style={{
                          backgroundColor: `${meta.badgeColor}22`,
                          color: meta.badgeColor,
                        }}
                      >
                        {liveCount} itens
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5 pt-1">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {onCancel && (
                <button
                  type="button"
                  data-focusable="true"
                  onClick={onCancel}
                  className="kids-nav-btn flex-1 sm:flex-none px-4 py-2.5 rounded-[12px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-xs sm:text-sm font-semibold text-white transition cursor-pointer"
                >
                  Voltar
                </button>
              )}
              {onOpenFolders && (
                <button
                  type="button"
                  data-focusable="true"
                  onClick={onOpenFolders}
                  className="kids-nav-btn flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[12px] bg-white/[0.09] hover:bg-white/[0.15] border border-white/15 text-xs sm:text-sm font-bold text-white transition cursor-pointer"
                >
                  <FolderOpen size={16} weight="duotone" className="text-amber-300" />
                  <span>
                    Gerenciar Pastas{customFoldersCount > 0 ? ` (${customFoldersCount})` : ''}
                  </span>
                </button>
              )}
            </div>

            <button
              type="button"
              data-focusable="true"
              data-tv-autofocus="true"
              onClick={handleConfirm}
              className="kids-nav-btn w-full sm:w-auto px-7 py-2.5 rounded-[12px] font-display text-xs sm:text-sm font-extrabold shadow-lg transition cursor-pointer"
              style={{
                background: 'var(--kids-btn-grad, linear-gradient(135deg, #56C2FF 0%, #3B9BFF 100%))',
                color: 'var(--kids-accent-fg, #071733)',
              }}
            >
              {context === 'change_filter'
                ? `Aplicar filtro ${KIDS_FILTER_LEVEL_META[selectedLevel].label}`
                : `Concordo e entrar (${KIDS_FILTER_LEVEL_META[selectedLevel].label})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
