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
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-[12px] bg-[#101827] border border-white/10 p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[10px] bg-[#172235] border border-white/10 flex items-center justify-center text-[#25DCC3] shrink-0">
              {mode === 'verify' ? <LockSimple size={20} weight="fill" /> : <ShieldCheck size={20} weight="fill" />}
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#F4F7FB]">{heading}</h2>
              <p className="text-xs text-[#8996A8] mt-0.5 leading-snug">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-[#8996A8] hover:text-[#F4F7FB] hover:bg-white/10 cursor-pointer"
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
                    ? 'bg-[#172235] border-[#25DCC3] text-[#F4F7FB]'
                    : 'bg-[#080D16] border-white/10 text-[#8996A8]'
                }`}
              >
                {filled ? '•' : ''}
              </div>
            );
          })}
        </div>

        {error && (
          <p className="mt-3 text-center text-xs font-semibold text-[#E5484D]">{error}</p>
        )}

        {/* TV / Touch Numeric Keypad */}
        <div className="mt-5 grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => pushDigit(n)}
              className="h-12 rounded-[8px] bg-[#172235] hover:bg-[#1e2d45] border border-white/10 text-base font-bold text-[#F4F7FB] tabular-nums active:scale-95 transition cursor-pointer"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={onCancel}
            className="h-12 rounded-[8px] bg-transparent hover:bg-white/5 text-xs font-semibold text-[#8996A8] hover:text-[#F4F7FB] transition cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => pushDigit('0')}
            className="h-12 rounded-[8px] bg-[#172235] hover:bg-[#1e2d45] border border-white/10 text-base font-bold text-[#F4F7FB] tabular-nums active:scale-95 transition cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={popDigit}
            aria-label="Apagar dígito"
            className="h-12 rounded-[8px] bg-[#172235] hover:bg-[#1e2d45] border border-white/10 text-[#F4F7FB] flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            <Backspace size={20} weight="regular" />
          </button>
        </div>
      </div>
    </div>
  );
};
