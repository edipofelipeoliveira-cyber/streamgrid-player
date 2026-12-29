import React, { useEffect, useState } from 'react';
import { Backspace, LockSimple, ShieldCheck, X } from '@phosphor-icons/react';

interface ParentalPinModalProps {
  mode: 'verify' | 'setup';
  title?: string;
  subtitle?: string;
  expectedPin?: string;
  onSuccess: (pin: string) => void;
  onCancel: () => void;
}

export const ParentalPinModal: React.FC<ParentalPinModalProps> = ({
  mode,
  title,
  subtitle,
  expectedPin = '',
  onSuccess,
  onCancel,
}) => {
  const [digits, setDigits] = useState('');
  const [confirmDigits, setConfirmDigits] = useState('');
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [error, setError] = useState<string | null>(null);

  const activeValue = step === 'enter' ? digits : confirmDigits;

  const pushDigit = (d: string) => {
    setError(null);
    if (step === 'enter') {
      if (digits.length >= 4) return;
      const next = digits + d;
      setDigits(next);
      if (next.length === 4) {
        if (mode === 'verify') {
          if (next === expectedPin) {
            onSuccess(next);
          } else {
            setError('PIN incorreto. Tente novamente.');
            setDigits('');
          }
        } else {
          setStep('confirm');
        }
      }
    } else {
      if (confirmDigits.length >= 4) return;
      const next = confirmDigits + d;
      setConfirmDigits(next);
      if (next.length === 4) {
        if (next === digits) {
          onSuccess(next);
        } else {
          setError('Os PINs não coincidem. Digite novamente.');
          setDigits('');
          setConfirmDigits('');
          setStep('enter');
        }
      }
    }
  };

  const popDigit = () => {
    setError(null);
    if (step === 'enter') setDigits((v) => v.slice(0, -1));
    else setConfirmDigits((v) => v.slice(0, -1));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      } else if (e.key === 'Backspace') {
        popDigit();
      } else if (/^[0-9]$/.test(e.key)) {
        pushDigit(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digits, confirmDigits, step, mode, expectedPin]);

  const heading =
    title ||
    (mode === 'verify'
      ? 'Conteúdo protegido por PIN'
      : step === 'enter'
        ? 'Criar PIN Parental'
        : 'Confirmar PIN Parental');

  const description =
    subtitle ||
    (mode === 'verify'
      ? 'Digite o PIN mestre de 4 dígitos para liberar este conteúdo.'
      : step === 'enter'
        ? 'Escolha 4 dígitos para proteger categorias, conteúdo +18 e o Modo Infantil.'
        : 'Digite os mesmos 4 dígitos novamente para confirmar.');

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        data-tv-scope="modal"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="vistuno-modal-in vistuno-dock-surface w-full max-w-sm rounded-[16px] bg-surface border border-white/[0.09] p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[10px] bg-elevated border border-white/10 flex items-center justify-center text-accent shrink-0">
              {mode === 'verify' ? <LockSimple size={20} weight="fill" /> : <ShieldCheck size={20} weight="fill" />}
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-ink">{heading}</h2>
              <p className="text-xs text-muted mt-0.5 leading-snug">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-white/10 cursor-pointer"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        {/* 4-dot PIN indicator */}
        <div className="mt-6 flex items-center justify-center gap-3">
          {[0, 1, 2, 3].map((i) => {
            const filled = i < activeValue.length;
            return (
              <div
                key={i}
                className={`w-12 h-14 rounded-[10px] border flex items-center justify-center text-xl font-bold tabular-nums transition ${
                  filled
                    ? 'bg-elevated border-accent text-ink'
                    : 'bg-canvas border-white/10 text-muted'
                }`}
              >
                {filled ? '•' : ''}
              </div>
            );
          })}
        </div>

        {error && (
          <p className="mt-3 text-center text-xs font-semibold text-live">{error}</p>
        )}

        {/* TV / Touch Numeric Keypad */}
        <div className="mt-5 grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n, idx) => (
            <button
              key={n}
              type="button"
              data-focusable="true"
              data-tv-autofocus={idx === 0 ? 'true' : undefined}
              onClick={() => pushDigit(n)}
              className="h-12 rounded-[10px] bg-elevated hover:bg-elevated/80 border border-white/[0.09] text-base font-bold text-ink tabular-nums active:scale-95 transition-colors cursor-pointer"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={onCancel}
            className="h-12 rounded-[8px] bg-transparent hover:bg-white/5 text-xs font-semibold text-muted hover:text-ink transition cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => pushDigit('0')}
            className="h-12 rounded-[8px] bg-elevated hover:bg-elevated/80 border border-white/10 text-base font-bold text-ink tabular-nums active:scale-95 transition cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={popDigit}
            aria-label="Apagar dígito"
            className="h-12 rounded-[8px] bg-elevated hover:bg-elevated/80 border border-white/10 text-ink flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            <Backspace size={20} weight="regular" />
          </button>
        </div>
      </div>
    </div>
  );
};
