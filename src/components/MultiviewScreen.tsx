import React, { useMemo, useState } from 'react';
import { Columns2, Maximize2, Plus, Search, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import type { LiveChannel, MultiviewSlot } from '../types/media';
import { VideoSurface } from './VideoSurface';
import { smartMatch } from '../utils/dedupe';

interface MultiviewScreenProps {
  channels: LiveChannel[];
  slots: MultiviewSlot[];
  onUpdateSlot: (slotId: number, channel: LiveChannel | null) => void;
  onAddSlot: () => void;
  onRemoveSlot: (slotId: number) => void;
  onOpenFullscreen: (channel: LiveChannel) => void;
}

export const MultiviewScreen: React.FC<MultiviewScreenProps> = ({
  channels,
  slots,
  onUpdateSlot,
  onAddSlot,
  onRemoveSlot,
  onOpenFullscreen,
}) => {
  const [audioSlotId, setAudioSlotId] = useState<number>(slots[0]?.slotId ?? 1);
  const [pickingSlotId, setPickingSlotId] = useState<number | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');

  const filteredChannels = useMemo(() => {
    if (!pickerQuery.trim()) return channels.slice(0, 120);
    return channels.filter((c) => smartMatch(`${c.name} ${c.categoryName}`, pickerQuery)).slice(0, 120);
  }, [channels, pickerQuery]);

  const gridCols = slots.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2';

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-white/[0.06] bg-[#080c15]/80 backdrop-blur-md flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Columns2 className="w-5 h-5 accent-text shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-sm font-bold text-white truncate">Multi-Tela (até 4 canais)</h1>
            <p className="text-[11px] text-slate-400 truncate">
              Toque em uma tela para ativar o áudio exclusivo.
            </p>
          </div>
        </div>

        {slots.length < 4 && (
          <button
            type="button"
            onClick={onAddSlot}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-semibold hover:brightness-110 active:scale-95 transition cursor-pointer shadow"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Adicionar Tela</span>
            <span className="tabular-nums">({slots.length}/4)</span>
          </button>
        )}
      </div>

      {/* Multi-Screen Grid */}
      <div className={`flex-1 p-3 sm:p-4 grid ${gridCols} gap-3 min-h-0 overflow-y-auto`}>
        {slots.map((slot, idx) => {
          const isAudioActive = audioSlotId === slot.slotId;
          return (
            <div
              key={slot.slotId}
              onClick={() => setAudioSlotId(slot.slotId)}
              className={`relative rounded-2xl overflow-hidden bg-[#0e1422] border-2 transition flex flex-col min-h-[210px] sm:min-h-[240px] ${
                isAudioActive ? 'accent-border shadow-[0_0_24px_-6px_var(--accent-glow)]' : 'border-white/10'
              }`}
            >
              {slot.channel ? (
                <>
                  <div className="flex-1 relative min-h-0 aspect-video md:aspect-auto">
                    <VideoSurface
                      src={slot.channel.streamUrl}
                      fallbackSrc={slot.channel.fallbackUrl}
                      isLive={true}
                      muted={!isAudioActive}
                      autoPlay={true}
                      compactError={true}
                    />
                  </div>

                  <div className="px-3 py-2 bg-[#090e19] border-t border-white/10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-mono tabular-nums text-slate-300">
                        T{idx + 1}
                      </span>
                      <span className="text-xs font-semibold text-white truncate">{slot.channel.name}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAudioSlotId(slot.slotId);
                        }}
                        className={`p-2 rounded-lg text-xs transition cursor-pointer ${
                          isAudioActive ? 'accent-bg text-white' : 'bg-white/[0.06] text-slate-400 hover:text-white'
                        }`}
                        title={isAudioActive ? 'Áudio ativo' : 'Ativar áudio'}
                      >
                        {isAudioActive ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPickingSlotId(slot.slotId);
                          setPickerQuery('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-[11px] font-medium text-slate-200 transition cursor-pointer"
                      >
                        Trocar
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (slot.channel) onOpenFullscreen(slot.channel);
                        }}
                        className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/10 text-slate-200 transition cursor-pointer"
                        title="Tela Cheia"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>

                      {slots.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveSlot(slot.slotId);
                          }}
                          className="p-2 rounded-lg bg-white/[0.06] hover:bg-rose-500/80 text-slate-300 hover:text-white transition cursor-pointer"
                          title="Remover tela"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-slate-400">
                    <Plus className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold text-slate-200">Tela {idx + 1} vazia</p>
                    <p className="text-xs text-slate-500 mt-0.5">Escolha um canal ao vivo para exibir aqui</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPickingSlotId(slot.slotId);
                        setPickerQuery('');
                      }}
                      className="px-4 py-2 rounded-xl bg-white text-slate-950 text-xs font-bold hover:bg-slate-200 active:scale-95 transition cursor-pointer"
                    >
                      Selecionar Canal
                    </button>
                    {slots.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveSlot(slot.slotId);
                        }}
                        className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 text-xs text-slate-300 cursor-pointer"
                      >
                        Remover
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile Bottom-Sheet / Desktop Channel Picker Modal */}
      {pickingSlotId !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setPickingSlotId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[85dvh] glass-surface rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col pb-safe sm:pb-0"
          >
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white">Escolher canal para Multi-Tela</h3>
              <button
                type="button"
                onClick={() => setPickingSlotId(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-white/[0.06]">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  autoFocus
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Buscar canal..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-black/40 border border-white/10 text-base sm:text-xs text-white placeholder-slate-500"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filteredChannels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    onUpdateSlot(pickingSlotId, ch);
                    setPickingSlotId(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-3 rounded-xl hover:bg-white/[0.06] active:bg-white/10 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      <span className="font-mono tabular-nums text-slate-500 mr-2">{ch.num}</span>
                      {ch.name}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">{ch.categoryName}</p>
                  </div>
                  <span className="text-xs accent-text font-semibold shrink-0 ml-2">Adicionar</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
