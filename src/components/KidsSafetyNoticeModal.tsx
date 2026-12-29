import React, { useState } from 'react';
import { Check, ShieldCheck, ShieldStar, Sparkle } from '@phosphor-icons/react';
import { VistunoKidsLogo } from './VistunoKidsLogo';
import { setAcceptedKidsNotice } from '../services/storage';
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
  onConfirm: (selectedLevel: KidsFilterLevel) => void;
  onCancel?: () => void;
}

const LEVELS: KidsFilterLevel[] = ['rigoroso', 'moderado', 'leve'];

/**
 * Interactive 3-level Kids Filter selector & parental notice.
 * Shown when creating/entering VISTUNO KIDS (with "Não lembrar novamente" cookie)
 * or whenever parents adjust the Kids safety level from the top bar.
 */
export const KidsSafetyNoticeModal: React.FC<KidsSafetyNoticeModalProps> = ({
  context,
  currentLevel,
  countsByLevel,
  onConfirm,
  onCancel,
}) => {
  const [selectedLevel, setSelectedLevel] = useState<KidsFilterLevel>(
    () => currentLevel || loadKidsFilterLevel()
  );
  const [dontShowAgain, setDontShowAgain] = useState(true);

  const handleConfirm = () => {
    saveKidsFilterLevel(selectedLevel);
    if (context !== 'change_filter' && dontShowAgain) {
      setAcceptedKidsNotice(true);
    }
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
      className="fixed inset-0 z-[70] bg-black/82 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kids-notice-title"
    >
      <div
        className="w-full max-w-2xl rounded-[24px] border shadow-[0_28px_80px_rgba(0,0,0,0.75)] overflow-hidden text-white my-auto"
        style={{
          background: 'var(--kids-surface, #141e4d)',
          borderColor: 'var(--kids-border, rgba(130,206,255,0.28))',
        }}
      >
        <div className="p-5 sm:p-7 space-y-5">
          {/* Header with official 3D VISTUNO KIDS emblem */}
          <div className="flex flex-col items-center text-center gap-2.5">
            <VistunoKidsLogo size="md" />
            <h2
              id="kids-notice-title"
              className="font-display text-lg sm:text-2xl font-extrabold text-white leading-snug"
            >
              {context === 'change_filter'
                ? 'Escolha o nível do filtro infantil'
                : 'Escolha o nível de proteção do VISTUNO KIDS'}
            </h2>
            <p className="text-xs sm:text-[13px] text-white/75 max-w-xl leading-relaxed">
              Nos <strong className="text-white">3 níveis</strong> o bloqueio contra conteúdo adulto (+18),
              terror, violência e animes pesados permanece <strong className="text-white">sempre ativo</strong>.
              Escolha o equilíbrio ideal entre proteção e quantidade de títulos:
            </p>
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
                      ? 'bg-white/[0.11] shadow-[0_12px_30px_rgba(0,0,0,0.35)]'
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

          {/* Don't remind me again checkbox (only on initial entry/creation) */}
          {context !== 'change_filter' && (
            <button
              type="button"
              role="checkbox"
              aria-checked={dontShowAgain}
              data-focusable="true"
              onClick={() => setDontShowAgain((v) => !v)}
              className="kids-nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-[14px] bg-black/25 hover:bg-black/35 border border-white/10 text-left transition cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="w-5 h-5 rounded-[6px] flex items-center justify-center shrink-0 transition-colors"
                style={{
                  backgroundColor: dontShowAgain ? 'var(--kids-accent, #56C2FF)' : 'rgba(0,0,0,0.35)',
                  color: dontShowAgain ? 'var(--kids-accent-fg, #071733)' : 'transparent',
                  border: dontShowAgain ? 'none' : '1px solid rgba(255,255,255,0.3)',
                }}
              >
                <Check size={13} weight="bold" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-[13px] font-semibold text-white">
                  Salvar escolha e não mostrar ao entrar novamente
                </p>
                <p className="text-[11px] text-white/55">
                  Você pode alterar o nível do filtro a qualquer momento no menu superior do Kids.
                </p>
              </div>
            </button>
          )}

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-1">
            {onCancel && (
              <button
                type="button"
                data-focusable="true"
                onClick={onCancel}
                className="kids-nav-btn w-full sm:w-auto px-5 py-2.5 rounded-[12px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-xs sm:text-sm font-semibold text-white transition cursor-pointer"
              >
                Cancelar
              </button>
            )}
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
                : `Entrar com filtro ${KIDS_FILTER_LEVEL_META[selectedLevel].label}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
