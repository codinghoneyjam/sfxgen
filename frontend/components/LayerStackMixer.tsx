import React, { useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Cpu,
  Headphones,
  Layers,
  Music2,
  Plus,
  Power,
  Radio,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  INSTRUMENT_MODEL_LABELS,
  INSTRUMENT_SHORT_BADGE,
  SEMITONE_INTERVAL_OPTIONS,
} from '../constants';
import {
  FilterCurveType,
  InstrumentLayer,
  InstrumentModel,
  OscillatorShape,
  PitchCurveType,
  SavedInstrumentPreset,
  SoloTarget,
  SynthPatch,
  TransientMode,
} from '../types';
import { KnobSlider } from './KnobSlider';

interface LayerStackMixerProps {
  patch: SynthPatch;
  soloTarget: SoloTarget;
  instrumentPresets: SavedInstrumentPreset[];
  onToggleSolo: (target: SoloTarget) => void;
  onAuditionSingle: (target: SoloTarget) => void;
  onUpdatePatch: <K extends keyof SynthPatch,>(key: K, value: SynthPatch[K]) => void;
  onUpdateInstrumentLayer: (id: string, partial: Partial<InstrumentLayer>) => void;
  onRemoveInstrumentLayer: (id: string) => void;
  onAddInstrumentFromPreset: (preset: SavedInstrumentPreset) => void;
  onSaveLayerAsInstrumentPreset: (layer: InstrumentLayer) => void;
}

export const LayerStackMixer: React.FC<LayerStackMixerProps> = ({
  patch,
  soloTarget,
  instrumentPresets,
  onToggleSolo,
  onAuditionSingle,
  onUpdatePatch,
  onUpdateInstrumentLayer,
  onRemoveInstrumentLayer,
  onAddInstrumentFromPreset,
  onSaveLayerAsInstrumentPreset,
}) => {
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [showQuickAddMenu, setShowQuickAddMenu] = useState(false);

  const toggleExpand = (id: string) => {
    setExpandedCardId((prev) => (prev === id ? null : id));
  };

  // Easy Macro Calculations
  const weaponMacro = Number(
    (((patch.transientEnabled ? patch.transientMix : 0) + (patch.coreEnabled ? patch.tonalMix : 0)) /
      2).toFixed(2)
  );
  const instMacro =
    patch.instrumentLayers.length > 0
      ? Number(
          (
            patch.instrumentLayers.reduce((acc, l) => acc + (l.enabled ? l.volume : 0), 0) /
            patch.instrumentLayers.length
          ).toFixed(2)
        )
      : 0;
  const sharpnessMacro = Number(
    Math.max(0, Math.min(1, (patch.filterEnd - 300) / (10500 - 300))).toFixed(2)
  );

  const handleWeaponMacro = (val: number) => {
    onUpdatePatch('transientMix', Math.min(1, Number((val * 1.05).toFixed(2))));
    onUpdatePatch('tonalMix', Math.min(1, Number((val * 0.9).toFixed(2))));
    onUpdatePatch('punch', Math.min(1, Number((0.25 + val * 0.65).toFixed(2))));
  };

  const handleInstMacro = (val: number) => {
    const updated = patch.instrumentLayers.map((l) => ({
      ...l,
      enabled: val > 0.02 ? true : l.enabled,
      volume: Number(Math.max(0, Math.min(1, val)).toFixed(2)),
    }));
    onUpdatePatch('instrumentLayers', updated);
  };

  const handleSharpnessMacro = (val: number) => {
    onUpdatePatch('filterEnd', Math.round(300 + val * 10200));
    onUpdatePatch('airShimmerDb', Number((-2 + val * 9).toFixed(1)));
    const updated = patch.instrumentLayers.map((l) => ({
      ...l,
      timbre: Number(Math.max(0.15, Math.min(1, 0.25 + val * 0.72)).toFixed(2)),
    }));
    onUpdatePatch('instrumentLayers', updated);
  };

  const isTransientSolo = soloTarget?.kind === 'transient';
  const isCoreSolo = soloTarget?.kind === 'core';
  const isNoiseSolo = soloTarget?.kind === 'noise';

  return (
    <div className="flex flex-col gap-5">
      {/* EASY 4-MACRO QUICK BAR */}
      <section className="bg-gradient-to-r from-slate-900 via-slate-900/95 to-cyan-950/30 border border-cyan-500/30 rounded-2xl p-4 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs sm:text-sm font-bold text-white">
              원터치 사운드 밸런스 매크로 (복잡한 설정 없이 4개 슬라이더로 전체 질감 완성)
            </h3>
          </div>
          <span className="text-[11px] text-cyan-300/80 font-mono">EASY MACRO CONTROL</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KnobSlider
            label="1. 무기 타격·코어 밀도"
            value={weaponMacro}
            min={0}
            max={1}
            step={0.01}
            accent="rose"
            onChange={handleWeaponMacro}
          />
          <KnobSlider
            label="2. 악기 레이어 존재감"
            value={instMacro}
            min={0}
            max={1}
            step={0.01}
            accent="violet"
            onChange={handleInstMacro}
          />
          <KnobSlider
            label="3. 참격 예리함 · 배음 밝기"
            value={sharpnessMacro}
            min={0}
            max={1}
            step={0.01}
            accent="amber"
            onChange={handleSharpnessMacro}
          />
          <KnobSlider
            label="4. 공간 잔향 · 여운 크기"
            value={patch.reverbMix}
            min={0}
            max={0.85}
            step={0.01}
            accent="emerald"
            onChange={(v) => onUpdatePatch('reverbMix', v)}
          />
        </div>
      </section>

      {/* SECTION A: STACKED INSTRUMENT RACK (쌓아서 조합하는 악기 블록) */}
      <section className="bg-slate-900/95 border border-violet-500/35 rounded-2xl p-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2.5 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Music2 className="w-4 h-4 text-violet-400" />
            <div>
              <h3 className="text-sm font-bold text-white">
                악기 레이어 스택 ({patch.instrumentLayers.length} / 5개 중첩 중)
              </h3>
              <p className="text-[11px] text-slate-400">
                여러 악기를 층층이 쌓고 각 악기만 단독 청음(SOLO)하거나 내 악기 프리셋으로 즉시 저장하세요.
              </p>
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              disabled={patch.instrumentLayers.length >= 5}
              onClick={() => setShowQuickAddMenu((v) => !v)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/50 text-violet-200 text-xs font-bold transition-colors disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
              <span>악기 레이어 쌓기 (+ 추가)</span>
            </button>

            {showQuickAddMenu && (
              <div className="absolute right-0 mt-2 w-72 z-20 rounded-2xl bg-slate-950 border border-violet-500/50 shadow-2xl p-2 flex flex-col gap-1 max-h-80 overflow-y-auto">
                <div className="px-2 py-1 text-[11px] font-bold text-violet-300 border-b border-slate-800">
                  스택에 추가할 악기 프리셋 선택
                </div>
                {instrumentPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onAddInstrumentFromPreset(preset);
                      setShowQuickAddMenu(false);
                    }}
                    className="text-left px-2.5 py-2 rounded-xl hover:bg-violet-500/15 transition-colors flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                        <span>{preset.name}</span>
                        {preset.isCustom && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300">
                            내 저장
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">{preset.categoryLabel}</div>
                    </div>
                    <span className="text-[10px] font-mono text-violet-300">+ 쌓기</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {patch.instrumentLayers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center">
            <p className="text-xs text-slate-400 mb-2">
              현재 쌓인 악기 레이어가 없습니다. 무기 효과음 위에 가야금, 다크 첼로, 타이코 북, 크리스탈 벨 등을 쌓아보세요!
            </p>
            <button
              type="button"
              onClick={() => setShowQuickAddMenu(true)}
              className="px-4 py-2 rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-200 text-xs font-semibold hover:bg-violet-500/30"
            >
              + 첫 번째 악기 레이어 추가하기
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {patch.instrumentLayers.map((layer, index) => {
              const isSolo = soloTarget?.kind === 'instrument' && soloTarget.id === layer.id;
              const isExpanded = expandedCardId === layer.id;

              return (
                <div
                  key={layer.id}
                  className={`rounded-xl border transition-all p-3 ${
                    !layer.enabled
                      ? 'bg-slate-950/40 border-slate-800/70 opacity-60'
                      : isSolo
                        ? 'bg-amber-950/25 border-amber-400/60 shadow-md shadow-amber-500/10'
                        : 'bg-slate-950/85 border-violet-500/30 hover:border-violet-400/50'
                  }`}
                >
                  {/* Compact Strip Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-[200px]">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateInstrumentLayer(layer.id, { enabled: !layer.enabled })
                        }
                        title={layer.enabled ? '레이어 끄기(Mute)' : '레이어 켜기'}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center border transition-colors ${
                          layer.enabled
                            ? 'bg-violet-500/25 border-violet-400 text-violet-200'
                            : 'bg-slate-900 border-slate-700 text-slate-500'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>

                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30">
                        INST 0{index + 1}
                      </span>

                      <input
                        type="text"
                        value={layer.name}
                        aria-label="악기 레이어 이름"
                        onChange={(e) =>
                          onUpdateInstrumentLayer(layer.id, { name: e.target.value })
                        }
                        className="bg-transparent text-xs sm:text-sm font-bold text-white focus:outline-none focus:border-b focus:border-violet-400 w-36 sm:w-44"
                      />

                      <span className="hidden sm:inline-block text-[11px] font-mono text-slate-400">
                        [{INSTRUMENT_SHORT_BADGE[layer.model]} ·{' '}
                        {layer.octave >= 0 ? `+${layer.octave}` : layer.octave}oct ·{' '}
                        {(layer.delaySec * 1000).toFixed(0)}ms]
                      </span>
                    </div>

                    {/* Quick Audition / Solo / Save Preset / Expand Controls */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAuditionSingle({ kind: 'instrument', id: layer.id })}
                        title="이 악기 레이어 소리만 1회 단독 미리듣기"
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-violet-400" />
                        <span>단독 듣기</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onToggleSolo(isSolo ? null : { kind: 'instrument', id: layer.id })
                        }
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold transition-colors ${
                          isSolo
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        <Headphones className="w-3 h-3" />
                        <span>SOLO</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSaveLayerAsInstrumentPreset(layer)}
                        title="현재 악기 설정을 악기 프리셋 보관함에 저장합니다"
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px] font-medium"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">악기 프리셋 저장</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleExpand(layer.id)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-violet-300"
                      >
                        <span>{isExpanded ? '접기' : '세부 조절'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveInstrumentLayer(layer.id)}
                        title="이 악기 레이어 삭제"
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/60 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Always-Visible Quick Row: Instrument Selector + Volume + Timing Stagger */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3 pt-2.5 border-t border-slate-800/80 items-end">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">악기 음색 모델</label>
                      <select
                        value={layer.model}
                        onChange={(e) =>
                          onUpdateInstrumentLayer(layer.id, {
                            model: e.target.value as InstrumentModel,
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-violet-200 outline-none focus:border-violet-400"
                      >
                        {(Object.keys(INSTRUMENT_MODEL_LABELS) as InstrumentModel[]).map((m) => (
                          <option key={m} value={m}>
                            {INSTRUMENT_MODEL_LABELS[m]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <KnobSlider
                      label="레이어 볼륨 (Volume)"
                      value={layer.volume}
                      min={0}
                      max={1}
                      step={0.01}
                      accent="violet"
                      onChange={(v) => onUpdateInstrumentLayer(layer.id, { volume: v })}
                    />

                    <KnobSlider
                      label="발음 타이밍 시간차 (Stagger)"
                      value={layer.delaySec}
                      min={0}
                      max={0.4}
                      step={0.005}
                      unit="s"
                      accent="fuchsia"
                      formatValue={(v) => (v === 0 ? '0ms (즉시)' : `+${Math.round(v * 1000)}ms`)}
                      onChange={(v) => onUpdateInstrumentLayer(layer.id, { delaySec: v })}
                    />
                  </div>

                  {/* Expandable Detailed Instrument Shaping */}
                  {isExpanded && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-3 pt-3 border-t border-slate-800/70 bg-slate-900/50 p-3 rounded-xl">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          음정 간격 쌓기 (하모니)
                        </label>
                        <select
                          value={layer.semitoneOffset}
                          onChange={(e) =>
                            onUpdateInstrumentLayer(layer.id, {
                              semitoneOffset: parseInt(e.target.value, 10),
                            })
                          }
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-fuchsia-200 outline-none"
                        >
                          {SEMITONE_INTERVAL_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <KnobSlider
                        label="옥타브 위치"
                        value={layer.octave}
                        min={-2}
                        max={2}
                        step={1}
                        accent="violet"
                        formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)} oct`}
                        onChange={(v) => onUpdateInstrumentLayer(layer.id, { octave: v })}
                      />

                      <KnobSlider
                        label="배음 밝기 · 압력"
                        value={layer.timbre}
                        min={0.05}
                        max={1}
                        step={0.01}
                        accent="violet"
                        onChange={(v) => onUpdateInstrumentLayer(layer.id, { timbre: v })}
                      />

                      <KnobSlider
                        label="어택 (도달 속도)"
                        value={layer.attack}
                        min={0.002}
                        max={0.45}
                        step={0.005}
                        unit="s"
                        accent="violet"
                        onChange={(v) => onUpdateInstrumentLayer(layer.id, { attack: v })}
                      />

                      <KnobSlider
                        label="울림 여운 (Decay)"
                        value={layer.decay}
                        min={0.08}
                        max={2.8}
                        step={0.02}
                        unit="s"
                        accent="violet"
                        onChange={(v) => onUpdateInstrumentLayer(layer.id, { decay: v })}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION B: WEAPON CORE SOUND MODULES (깔끔하게 분리된 3대 무기 음향 블록) */}
      <section className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl">
        <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" />
            <div>
              <h3 className="text-sm font-bold text-white">
                무기 물리·에너지 3대 베이스 트랙
              </h3>
              <p className="text-[11px] text-slate-400">
                필요 없는 성분을 끄면(OFF) 소리가 섞이지 않고 훨씬 깨끗해집니다.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {/* WEAPON TRACK 1: PHYSICAL TRANSIENT */}
          <div
            className={`rounded-xl border p-3 transition-all ${
              !patch.transientEnabled
                ? 'bg-slate-950/40 border-slate-800 opacity-55'
                : isTransientSolo
                  ? 'bg-amber-950/25 border-amber-400/60'
                  : 'bg-slate-950/85 border-rose-500/30'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onUpdatePatch('transientEnabled', !patch.transientEnabled)}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                    patch.transientEnabled
                      ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                      : 'bg-slate-900 border-slate-700 text-slate-500'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                </button>
                <Cpu className="w-4 h-4 text-rose-400" />
                <span className="text-xs sm:text-sm font-bold text-white">
                  무기 트랙 1 · 초기 물리 타격 (활 시위 / 검신 금속 / 스파크)
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onAuditionSingle({ kind: 'transient' })}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200"
                >
                  <Volume2 className="w-3.5 h-3.5 text-rose-400" />
                  <span>단독 듣기</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSolo(isTransientSolo ? null : { kind: 'transient' })}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold ${
                    isTransientSolo
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  SOLO
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">타격 메커니즘</label>
                <select
                  value={patch.transientType}
                  onChange={(e) => onUpdatePatch('transientType', e.target.value as TransientMode)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-rose-200 outline-none"
                >
                  <option value="twang">활 시위 튕김 (Bow Twang)</option>
                  <option value="metallic">도검 강철 울림 (Katana Ring)</option>
                  <option value="zap">고전압 스파크 (Electric Zap)</option>
                  <option value="click">기계식 격발 클릭 (Mech Bolt)</option>
                  <option value="none">사용 안 함</option>
                </select>
              </div>
              <KnobSlider
                label="타격 볼륨"
                value={patch.transientMix}
                min={0}
                max={1}
                step={0.01}
                accent="rose"
                onChange={(v) => onUpdatePatch('transientMix', v)}
              />
              <KnobSlider
                label="시위·금속 튜닝 주파수"
                value={patch.transientPitch}
                min={60}
                max={2400}
                step={5}
                unit="Hz"
                accent="rose"
                onChange={(v) => onUpdatePatch('transientPitch', v)}
              />
            </div>
          </div>

          {/* WEAPON TRACK 2: ENERGY & SUB CORE */}
          <div
            className={`rounded-xl border p-3 transition-all ${
              !patch.coreEnabled
                ? 'bg-slate-950/40 border-slate-800 opacity-55'
                : isCoreSolo
                  ? 'bg-amber-950/25 border-amber-400/60'
                  : 'bg-slate-950/85 border-cyan-500/30'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onUpdatePatch('coreEnabled', !patch.coreEnabled)}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                    patch.coreEnabled
                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                      : 'bg-slate-900 border-slate-700 text-slate-500'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                </button>
                <Radio className="w-4 h-4 text-cyan-400" />
                <span className="text-xs sm:text-sm font-bold text-white">
                  무기 트랙 2 · 신스 에너지 코어 & 서브베이스 (레이저 / EMP 저역)
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onAuditionSingle({ kind: 'core' })}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200"
                >
                  <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>단독 듣기</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSolo(isCoreSolo ? null : { kind: 'core' })}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold ${
                    isCoreSolo
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  SOLO
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">파형 · 피치 방향</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={patch.waveform}
                    onChange={(e) => onUpdatePatch('waveform', e.target.value as OscillatorShape)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-cyan-200 outline-none"
                  >
                    <option value="sine">Sine</option>
                    <option value="triangle">Tri</option>
                    <option value="sawtooth">Saw</option>
                    <option value="square">Square</option>
                  </select>
                  <select
                    value={patch.pitchCurve}
                    onChange={(e) => onUpdatePatch('pitchCurve', e.target.value as PitchCurveType)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-cyan-200 outline-none"
                  >
                    <option value="exp">하강(타격)</option>
                    <option value="rise-drop">충전참격</option>
                    <option value="bounce">탄성시위</option>
                    <option value="linear">직선스윕</option>
                  </select>
                </div>
              </div>
              <KnobSlider
                label="에너지 코어 볼륨"
                value={patch.tonalMix}
                min={0}
                max={1}
                step={0.01}
                accent="cyan"
                onChange={(v) => onUpdatePatch('tonalMix', v)}
              />
              <KnobSlider
                label="서브베이스 진동"
                value={patch.subMix}
                min={0}
                max={1}
                step={0.01}
                accent="cyan"
                onChange={(v) => onUpdatePatch('subMix', v)}
              />
              <KnobSlider
                label="기준 음정 (Root Hz)"
                value={patch.startFreq}
                min={35}
                max={2400}
                step={1}
                unit="Hz"
                accent="cyan"
                onChange={(v) => onUpdatePatch('startFreq', v)}
              />
            </div>
          </div>

          {/* WEAPON TRACK 3: KINETIC AIR / WHOOSH / BLAST NOISE */}
          <div
            className={`rounded-xl border p-3 transition-all ${
              !patch.noiseEnabled
                ? 'bg-slate-950/40 border-slate-800 opacity-55'
                : isNoiseSolo
                  ? 'bg-amber-950/25 border-amber-400/60'
                  : 'bg-slate-950/85 border-amber-500/30'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onUpdatePatch('noiseEnabled', !patch.noiseEnabled)}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                    patch.noiseEnabled
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-slate-900 border-slate-700 text-slate-500'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                </button>
                <Activity className="w-4 h-4 text-amber-400" />
                <span className="text-xs sm:text-sm font-bold text-white">
                  무기 트랙 3 · 공기 가르기 & 폭발 파열음 (칼 휘두르기 / 화살 바람)
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onAuditionSingle({ kind: 'noise' })}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200"
                >
                  <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>단독 듣기</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSolo(isNoiseSolo ? null : { kind: 'noise' })}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold ${
                    isNoiseSolo
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  SOLO
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">바람·폭발 궤적</label>
                <select
                  value={patch.filterCurve}
                  onChange={(e) => onUpdatePatch('filterCurve', e.target.value as FilterCurveType)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-amber-200 outline-none"
                >
                  <option value="bell">휘두르기 벨 커브 (도검/화살 풍압)</option>
                  <option value="sweep">직선 폭발 스윕 (EMP/총성 파열)</option>
                </select>
              </div>
              <KnobSlider
                label="바람·노이즈 볼륨"
                value={patch.noiseMix}
                min={0}
                max={1}
                step={0.01}
                accent="amber"
                onChange={(v) => onUpdatePatch('noiseMix', v)}
              />
              <KnobSlider
                label="절단 날카로움 주파수"
                value={patch.filterEnd}
                min={120}
                max={12000}
                step={20}
                unit="Hz"
                accent="amber"
                onChange={(v) => onUpdatePatch('filterEnd', v)}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
