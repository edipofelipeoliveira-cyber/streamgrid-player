import React, { useState } from 'react';
import { Check, Info, ShieldCheck } from '@phosphor-icons/react';
import { VistunoKidsLogo } from './VistunoKidsLogo';
import { setAcceptedKidsNotice } from '../services/storage';

interface KidsSafetyNoticeModalProps {
  context: 'create_profile' | 'enter_kids';
  onConfirm: () => void;
  onCancel?: () => void;
}

/**
 * Clean, transparent parental notice explaining that VISTUNO KIDS uses an ultra-strict
 * filter to block non-kids titles, which can reduce catalog size depending on
 * how each external playlist names its categories.
 * "Não lembrar novamente" is persisted in browser cookies + localStorage.
 */
export const KidsSafetyNoticeModal: React.FC<KidsSafetyNoticeModalProps> = ({
  context,
  onConfirm,
  onCancel,
}) => {
  const [dontShowAgain, setDontShowAgain] = useState(true);

  const handleConfirm = () => {
    if (dontShowAgain) {
      setAcceptedKidsNotice(true);
    }
    onConfirm();
  };

  return (
    <div
      data-tv-scope="modal"
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kids-notice-title"
    >
      <div className="w-full max-w-lg rounded-[20px] bg-[#141c44] border border-white/12 shadow-[0_28px_80px_rgba(0,0,0,0.75)] overflow-hidden text-white">
        <div className="p-6 sm:p-7 space-y-5">
          {/* Header with official 3D VISTUNO KIDS emblem */}
          <div className="flex flex-col items-center text-center gap-3">
            <VistunoKidsLogo size="md" />
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#25DCC3]/12 border border-[#25DCC3]/25 text-[#25DCC3] text-[11px] font-semibold">
              <ShieldCheck size={14} weight="fill" />
              Filtro Infantil de Rigor Máximo
            </span>
          </div>

          {/* Core disclaimer */}
          <div className="space-y-3 text-left">
            <h2
              id="kids-notice-title"
              className="font-display text-lg sm:text-xl font-bold text-white text-center leading-snug"
            >
              {context === 'create_profile'
                ? 'Como funciona o catálogo no Perfil Kids'
                : 'Aviso sobre o filtro do VISTUNO KIDS'}
            </h2>

            <div className="rounded-[14px] bg-[#0e1535] border border-white/[0.08] p-4 space-y-3 text-xs sm:text-[13px] text-white/80 leading-relaxed">
              <p>
                Para proteger as crianças ao máximo, o <strong className="text-white">VISTUNO KIDS</strong> valida sua
                lista com rigor máximo e exibe apenas títulos de categorias comprovadamente infantis, barrando qualquer
                indício de conteúdo adulto, terror, violência, suspense ou romance.
              </p>
              <p className="flex items-start gap-2.5 text-white/90 bg-[#1a2352] border border-white/10 rounded-[10px] p-3">
                <Info size={18} weight="fill" className="text-[#25DCC3] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-white">Importante:</strong> esse bloqueio rigoroso pode limitar bastante a
                  quantidade de conteúdos disponíveis e variar de lista para lista, conforme a forma como cada provedor
                  organiza suas categorias.
                </span>
              </p>
            </div>
          </div>

          {/* Don't remind me again checkbox (saved in cookie) */}
          <button
            type="button"
            role="checkbox"
            aria-checked={dontShowAgain}
            data-focusable="true"
            onClick={() => setDontShowAgain((v) => !v)}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-[12px] bg-[#0e1535] hover:bg-[#192354] border border-white/10 text-left transition cursor-pointer"
          >
            <span
              aria-hidden="true"
              className={`w-5 h-5 rounded-[6px] flex items-center justify-center shrink-0 transition-colors ${
                dontShowAgain
                  ? 'bg-[#25DCC3] text-[#0c1330]'
                  : 'bg-black/30 border border-white/30 text-transparent'
              }`}
            >
              <Check size={13} weight="bold" />
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-[13px] font-semibold text-white">Não lembrar novamente</p>
              <p className="text-[11px] text-white/55">Salvar minha ciência nos cookies deste navegador.</p>
            </div>
          </button>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-1">
            {onCancel && (
              <button
                type="button"
                data-focusable="true"
                onClick={onCancel}
                className="w-full sm:w-auto px-5 py-2.5 rounded-[10px] bg-[#1b2454] hover:bg-[#232f6b] border border-white/10 text-xs sm:text-sm font-semibold text-white transition cursor-pointer"
              >
                Voltar
              </button>
            )}
            <button
              type="button"
              data-focusable="true"
              data-tv-autofocus="true"
              onClick={handleConfirm}
              className="w-full sm:w-auto px-6 py-2.5 rounded-[10px] bg-[#25DCC3] hover:brightness-105 text-[#0b122e] font-display text-xs sm:text-sm font-bold shadow-lg transition cursor-pointer"
            >
              Estou ciente, continuar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
