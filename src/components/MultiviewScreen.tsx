import React, { useMemo, useState } from 'react';
import {
  ArrowsOutSimple,
  Columns,
  MagnifyingGlass,
  Plus,
  SpeakerHigh,
  SpeakerSlash,
  Trash,
  X,
} from '@phosphor-icons/react';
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
    <div className="flex-1 flex flex-col min-h-0 bg-[#080D16]">
      <div className="shrink-0 px-5 sm:px-8 py-3.5 border-b border-white/10 bg-[#101827] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Columns size={20} weight="regular" className="text-[#25DCC3] shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-semibold text-[#F4F7FB] truncate">
              Multi-Tela (até 4 canais)
            </h1>
            <p className="text-xs text-[#8996A8] truncate">Clique em uma tela para ativar o áudio exclusivo.</p>
          </div>
        </div>

        {slots.length < 4 && (
          <button
            type="button"
            onClick={onAddSlot}
            className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-xs font-bold cursor-pointer"
          >
            <Plus size={15} weight="bold" />
            <span className="hidden sm:inline">Adicionar Tela</span>
            <span className="tabular-nums">({slots.length}/4)</span>
          </button>
        )}
      </div>

      <div className={`flex-1 p-4 grid ${gridCols} gap-4 min-h-0 overflow-y-auto`}>
        {slots.map((slot, idx) => {
          const isAudioActive = audioSlotId === slot.slotId;
          return (
            <div
              key={slot.slotId}
              onClick={() => setAudioSlotId(slot.slotId)}
              className={`relative rounded-[10px] overflow-hidden bg-[#101827] border-2 transition flex flex-col min-h-[220px] ${
                isAudioActive ? 'border-[#25DCC3]' : 'border-white/10'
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

                  <div className="px-3.5 py-2.5 bg-[#101827] border-t border-white/10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-1.5 py-0.5 rounded-[5px] bg-[#172235] text-[10px] font-mono tabular-nums text-[#8996A8]">
                        T{idx + 1}
                      </span>
                      <span className="text-xs font-semibold text-[#F4F7FB] truncate">{slot.channel.name}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAudioSlotId(slot.slotId);
                        }}
                        className={`p-1.5 rounded-[6px] cursor-pointer ${
                          isAudioActive ? 'bg-[#25DCC3] text-[#080D16]' : 'bg-[#172235] text-[#8996A8]'
                        }`}
                        title={isAudioActive ? 'Áudio ativo' : 'Ativar áudio'}
                      >
                        {isAudioActive ? <SpeakerHigh size={15} weight="fill" /> : <SpeakerSlash size={15} weight="regular" />}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPickingSlotId(slot.slotId);
                          setPickerQuery('');
                        }}
                        className="px-2.5 py-1.5 rounded-[6px] bg-[#172235] hover:bg-[#1e2d45] text-[11px] font-medium text-[#F4F7FB] cursor-pointer"
                      >
                        Trocar
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (slot.channel) onOpenFullscreen(slot.channel);
                        }}
                        className="p-1.5 rounded-[6px] bg-[#172235] hover:bg-[#1e2d45] text-[#F4F7FB] cursor-pointer"
                        title="Tela Cheia"
                      >
                        <ArrowsOutSimple size={15} weight="bold" />
                      </button>

                      {slots.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveSlot(slot.slotId);
                          }}
                          className="p-1.5 rounded-[6px] bg-[#172235] hover:bg-[#E5484D] text-[#F4F7FB] cursor-pointer"
                          title="Remover tela"
                        >
                          <Trash size={15} weight="regular" />
                        </button>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
                  <div className="w-12 h-12 rounded-[10px] bg-[#172235] border border-white/10 flex items-center justify-center text-[#8996A8]">
                    <Plus size={22} weight="bold" />
                  </div>
                  <div>
                    <p className="font-display text-sm font-semibold text-[#F4F7FB]">Tela {idx + 1} vazia</p>
                    <p className="text-xs text-[#8996A8] mt-0.5">Escolha um canal ao vivo para exibir aqui</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPickingSlotId(slot.slotId);
                        setPickerQuery('');
                      }}
                      className="px-4 py-2 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-xs font-bold cursor-pointer"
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
                        className="px-3 py-2 rounded-[8px] bg-[#172235] border border-white/10 text-xs text-[#F4F7FB] cursor-pointer"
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

      {pickingSlotId !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setPickingSlotId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[85vh] bg-[#101827] border border-white/10 rounded-t-[16px] sm:rounded-[12px] overflow-hidden shadow-2xl flex flex-col pb-safe sm:pb-0"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#F4F7FB]">Escolher canal para Multi-Tela</h3>
              <button
                type="button"
                onClick={() => setPickingSlotId(null)}
                className="p-1.5 rounded-[8px] text-[#8996A8] hover:text-[#F4F7FB] hover:bg-white/10 cursor-pointer"
              >
                <X size={16} weight="bold" />
              </button>
            </div>
            <div className="p-3 border-b border-white/10">
              <div className="relative">
                <MagnifyingGlass size={15} weight="regular" className="text-[#8996A8] absolute left-3 top-2.5" />
                <input
                  type="text"
                  autoFocus
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Buscar canal..."
                  className="w-full pl-9 pr-3 py-2 rounded-[8px] bg-[#080D16] border border-white/10 text-xs text-[#F4F7FB] placeholder-[#8996A8]"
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
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-[8px] hover:bg-[#172235] text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F4F7FB] truncate">
                      <span className="font-mono tabular-nums text-[#8996A8] mr-2">{ch.num}</span>
                      {ch.name}
                    </p>
                    <p className="text-[11px] text-[#8996A8] truncate">{ch.categoryName}</p>
                  </div>
                  <span className="text-xs text-[#25DCC3] font-semibold shrink-0 ml-2">Adicionar</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
