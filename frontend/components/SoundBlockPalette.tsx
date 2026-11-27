import React, { useState } from 'react';
import {
  Bookmark,
  GripVertical,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { BUILTIN_SOUND_BLOCKS, CATEGORY_LABELS, PRESET_PATCHES } from '../constants';
import {
  SavedInstrumentPreset,
  SavedSfxPreset,
  SoundBlockTemplate,
  StudioMode,
  SynthPatch,
  WeaponCategory,
} from '../types';
import { audioEngine } from '../services/audioEngine';
import { LOCAL_PROMPT_SUGGESTIONS } from '../services/localPatchGenerator';

interface SoundBlockPaletteProps {
  studioMode: StudioMode;
  activePatchName: string;
  customInstPresets: SavedInstrumentPreset[];
  savedSfxPresets: SavedSfxPreset[];
  onApplyOrAddBlock: (block: SoundBlockTemplate) => void;
  onSelectFullPreset: (preset: SynthPatch) => void;
  onDeleteSavedSfx: (id: string) => void;
  onDeleteCustomInst: (id: string) => void;
  onOpenCustomInstModal: () => void;
  onGenerateAI: (prompt: string) => Promise<void>;
  isGeneratingAI: boolean;
  aiError: string | null;
}

const ACCENT_BORDER: Record<SoundBlockTemplate['accent'], string> = {
  rose: 'border-rose-500/35 hover:border-rose-400 bg-rose-950/15',
  cyan: 'border-cyan-500/35 hover:border-cyan-400 bg-cyan-950/15',
  amber: 'border-amber-500/35 hover:border-amber-400 bg-amber-950/15',
  violet: 'border-violet-500/35 hover:border-violet-400 bg-violet-950/15',
  emerald: 'border-emerald-500/35 hover:border-emerald-400 bg-emerald-950/20',
};

const ACCENT_BADGE: Record<SoundBlockTemplate['accent'], string> = {
  rose: 'text-rose-300 bg-rose-500/15',
  cyan: 'text-cyan-300 bg-cyan-500/15',
  amber: 'text-amber-300 bg-amber-500/15',
  violet: 'text-violet-300 bg-violet-500/15',
  emerald: 'text-emerald-300 bg-emerald-500/20',
};

export const SoundBlockPalette: React.FC<SoundBlockPaletteProps> = ({
  studioMode,
  activePatchName,
  customInstPresets,
  savedSfxPresets,
  onApplyOrAddBlock,
  onSelectFullPreset,
  onDeleteSavedSfx,
  onDeleteCustomInst,
  onOpenCustomInstModal,
  onGenerateAI,
  isGeneratingAI,
  aiError,
}) => {
  const [paletteTab, setPaletteTab] = useState<'blocks' | 'presets'>('blocks');
  const [blockFilter, setBlockFilter] = useState<'all' | 'weapon' | 'instrument'>('all');
  const [presetCategory, setPresetCategory] = useState<WeaponCategory>(WeaponCategory.ALL);
  const [aiInput, setAiInput] = useState('');

  const customBlocks: SoundBlockTemplate[] = customInstPresets.map((p) => ({
    id: p.id,
    name: p.name,
    roleTag: '내 저장 악기',
    description: p.description,
    group: 'custom',
    kind: 'instrument',
    accent: 'emerald',
    instrumentConfig: p.config,
  }));

  const allBlocks = [...customBlocks, ...BUILTIN_SOUND_BLOCKS];
  const visibleBlocks = allBlocks.filter((b) => {
    if (blockFilter === 'all') return true;
    if (blockFilter === 'weapon') return b.group === 'weapon';
    return b.group === 'instrument' || b.group === 'custom';
  });

  const filteredPresets =
    presetCategory === WeaponCategory.ALL
      ? PRESET_PATCHES
      : PRESET_PATCHES.filter((p) => p.category === presetCategory);

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, block: SoundBlockTemplate) => {
    e.dataTransfer.setData('application/cybersfx-block', JSON.stringify(block));
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <aside className="flex flex-col gap-4">
      {/* Main Palette Mode Switcher */}
      <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col gap-3.5">
        <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => setPaletteTab('blocks')}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              paletteTab === 'blocks'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <GripVertical className="w-3.5 h-3.5 text-cyan-400" />
            <span>소리 재료 블록</span>
          </button>

          <button
            type="button"
            onClick={() => setPaletteTab('presets')}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              paletteTab === 'presets'
                ? 'bg-violet-500/20 text-violet-200 border border-violet-400/50 shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-violet-400" />
            <span>완성 프리셋 & AI</span>
          </button>
        </div>

        {paletteTab === 'blocks' ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-300 leading-snug">
                {studioMode === 'single'
                  ? '블록을 탭(클릭)하면 해당 소리 1개로 즉시 전환됩니다. 데스크톱에서는 오른쪽 슬롯으로 드래그해도 됩니다.'
                  : '블록을 탭(클릭)하면 캔버스에 바로 추가됩니다. 데스크톱에서는 오른쪽 2D 캔버스로 드래그해 위치까지 지정할 수 있습니다.'}
              </p>
            </div>

            {/* Filter Pills + New Custom Instrument Button */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBlockFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    blockFilter === 'all'
                      ? 'bg-slate-800 text-white border border-slate-600'
                      : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  전체 ({allBlocks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBlockFilter('weapon')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    blockFilter === 'weapon'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  무기 원음
                </button>
                <button
                  type="button"
                  onClick={() => setBlockFilter('instrument')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    blockFilter === 'instrument'
                      ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40'
                      : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  악기 원음
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenCustomInstModal}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>내 악기 만들기</span>
              </button>
            </div>

            {/* Draggable Block Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[560px] overflow-y-auto pr-1">
              {visibleBlocks.map((blk) => (
                <div
                  key={blk.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, blk)}
                  onClick={() => onApplyOrAddBlock(blk)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onApplyOrAddBlock(blk);
                    }
                  }}
                  className={`group rounded-xl border p-2.5 cursor-grab active:cursor-grabbing transition-all select-none touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/80 flex flex-col justify-between gap-2 ${ACCENT_BORDER[blk.accent]}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-300 flex-shrink-0" />
                        <span className="text-xs font-bold text-white truncate">{blk.name}</span>
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          title="이 소리만 살짝 미리듣기"
                          onClick={(e) => {
                            e.stopPropagation();
                            audioEngine.triggerSoundBlockPreview(blk);
                          }}
                          className="p-1 rounded-md bg-slate-950/80 hover:bg-slate-800 text-slate-300 hover:text-cyan-300 border border-slate-800"
                        >
                          <Volume2 className="w-3 h-3" />
                        </button>

                        {blk.group === 'custom' && (
                          <button
                            type="button"
                            title="내 저장 악기 삭제"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteCustomInst(blk.id);
                            }}
                            className="p-1 rounded-md bg-slate-950/80 hover:bg-rose-950 text-slate-400 hover:text-rose-300 border border-slate-800"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-[10px] text-slate-400 line-clamp-2 leading-snug">
                      {blk.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-800/60">
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${ACCENT_BADGE[blk.accent]}`}
                    >
                      {blk.roleTag}
                    </span>
                    <span className="text-[10px] font-bold text-slate-300 group-hover:text-white">
                      {studioMode === 'single' ? '선택 →' : '+ 넣기'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          /* PRESETS & AI GENERATOR VIEW */
          <div className="flex flex-col gap-3.5">
            {/* Compact AI Sound Generator */}
            <div className="bg-slate-950/90 border border-cyan-500/30 rounded-xl p-3">
              <div className="flex items-center gap-1.5 mb-2">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-xs font-bold text-white">AI 한 줄 효과음 생성</span>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && aiInput.trim()) {
                      onGenerateAI(aiInput);
                    }
                  }}
                  placeholder="예: 가야금과 결합된 중력 카타나..."
                  className="flex-1 bg-slate-900 border border-slate-700 focus:border-cyan-400 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                />
                <button
                  type="button"
                  disabled={isGeneratingAI || !aiInput.trim()}
                  onClick={() => onGenerateAI(aiInput)}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-bold flex items-center gap-1 disabled:opacity-45"
                >
                  <Wand2 className={`w-3.5 h-3.5 ${isGeneratingAI ? 'animate-spin' : ''}`} />
                  <span>{isGeneratingAI ? '생성중' : '생성'}</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1 mt-2">
                {LOCAL_PROMPT_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setAiInput(suggestion)}
                    className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300 hover:text-cyan-200"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              {aiError && <p className="mt-2 text-[11px] text-rose-400">{aiError}</p>}
            </div>

            {/* User Saved Custom Full Presets */}
            {savedSfxPresets.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-violet-300 mb-1.5">
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>내가 저장한 효과음 ({savedSfxPresets.length})</span>
                </div>
                <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-1">
                  {savedSfxPresets.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-2.5 rounded-xl bg-violet-950/20 border border-violet-500/35 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectFullPreset(entry.patch)}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className="text-xs font-bold text-violet-200 truncate">
                          {entry.patch.name}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {entry.savedAt} 저장됨
                        </div>
                        {entry.tags && entry.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {entry.tags.map((tag) => (
                              <span
                                key={tag}
                                className="px-1.5 py-0.5 rounded bg-violet-500/15 text-[9px] text-violet-300"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSavedSfx(entry.id)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950 text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Category Filter + Built-in Presets */}
            <div className="flex flex-wrap gap-1">
              {(Object.keys(CATEGORY_LABELS) as WeaponCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPresetCategory(cat)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                    presetCategory === cat
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2 max-h-[420px] overflow-y-auto pr-1">
              {filteredPresets.map((preset) => {
                const isSelected = activePatchName === preset.name;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => onSelectFullPreset(preset)}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      isSelected
                        ? 'bg-cyan-950/40 border-cyan-400/60 shadow-md'
                        : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`text-xs font-bold ${
                          isSelected ? 'text-cyan-300' : 'text-slate-100'
                        }`}
                      >
                        {preset.name}
                      </span>
                      <Volume2 className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">{preset.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
