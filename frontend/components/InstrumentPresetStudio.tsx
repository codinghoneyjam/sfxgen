import React, { useState } from 'react';
import {
  BookmarkCheck,
  Download,
  Music2,
  PlusCircle,
  Save,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  INSTRUMENT_MODEL_LABELS,
  INSTRUMENT_SHORT_BADGE,
  SEMITONE_INTERVAL_OPTIONS,
} from '../constants';
import { InstrumentLayer, InstrumentModel, SavedInstrumentPreset } from '../types';
import { normalizeInstrumentPresets } from '../lib/patch';
import { audioEngine } from '../services/audioEngine';
import { KnobSlider } from './KnobSlider';

interface InstrumentPresetStudioProps {
  presets: SavedInstrumentPreset[];
  rootFreq: number;
  onSaveCustomPreset: (preset: SavedInstrumentPreset) => void;
  onDeleteCustomPreset: (id: string) => void;
  onImportPresets: (imported: SavedInstrumentPreset[]) => void;
  onAddPresetToStack: (preset: SavedInstrumentPreset) => void;
}

export const InstrumentPresetStudio: React.FC<InstrumentPresetStudioProps> = ({
  presets,
  rootFreq,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onImportPresets,
  onAddPresetToStack,
}) => {
  const [draftName, setDraftName] = useState('나만의 사이버 현악');
  const [draftCategory, setDraftCategory] = useState('커스텀 악기');
  const [draftDesc, setDraftDesc] = useState('직접 조율한 커스텀 악기 레이어 프리셋');
  const [draftConfig, setDraftConfig] = useState<Omit<InstrumentLayer, 'id' | 'enabled'>>({
    name: '나만의 사이버 현악',
    model: 'cyber_cello',
    volume: 0.82,
    octave: 0,
    semitoneOffset: 0,
    attack: 0.02,
    decay: 0.85,
    timbre: 0.78,
    delaySec: 0,
  });
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const loadPresetIntoEditor = (p: SavedInstrumentPreset) => {
    setDraftName(p.isCustom ? p.name : `${p.name} (커스텀)`);
    setDraftCategory(p.categoryLabel);
    setDraftDesc(p.description);
    setDraftConfig({ ...p.config });
    audioEngine.triggerStandaloneInstrument(p.config, rootFreq);
  };

  const handleSave = () => {
    const cleanName = draftName.trim() || '커스텀 악기 프리셋';
    const newPreset: SavedInstrumentPreset = {
      id: `custom-inst-${Date.now()}`,
      name: cleanName,
      categoryLabel: draftCategory.trim() || '내 악기',
      description: draftDesc.trim() || '사용자 정의 악기 프리셋',
      isCustom: true,
      config: {
        ...draftConfig,
        name: cleanName,
      },
    };
    onSaveCustomPreset(newPreset);
    setSaveNotice(`"${cleanName}" 프리셋이 보관함에 저장되었습니다!`);
    window.setTimeout(() => setSaveNotice(null), 2600);
  };

  const handleExportJson = () => {
    const customOnly = presets.filter((p) => p.isCustom);
    const target = customOnly.length > 0 ? customOnly : presets;
    const blob = new Blob([JSON.stringify(target, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cybersfx_instrument_presets.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) {
          setSaveNotice('프리셋 파일은 JSON 배열이어야 합니다.');
          return;
        }
        const valid = normalizeInstrumentPresets(parsed).map((item, idx) => ({
          ...item,
          id: `imported-inst-${Date.now()}-${idx}`,
          isCustom: true,
        }));
        if (valid.length > 0) {
          onImportPresets(valid);
          setSaveNotice(`${valid.length}개의 악기 프리셋을 불러왔습니다.`);
        } else {
          setSaveNotice('가져올 수 있는 악기 프리셋이 없습니다.');
        }
        window.setTimeout(() => setSaveNotice(null), 2600);
      } catch {
        setSaveNotice('올바른 JSON 프리셋 파일이 아닙니다.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-5">
      {/* EASY INSTRUMENT DESIGNER & SAVER */}
      <section className="bg-slate-900/95 border border-violet-500/40 rounded-2xl p-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Music2 className="w-5 h-5 text-violet-400" />
            <div>
              <h3 className="text-sm font-bold text-white">
                단독 악기 프리셋 조율기 (무기 소리와 섞이지 않고 순수 악기만 쉽게 설계·저장)
              </h3>
              <p className="text-[11px] text-slate-400">
                사용자 프리셋은 이 기기 브라우저에 자동 저장되며, JSON 파일로 내보내거나 불러올 수 있습니다.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => audioEngine.triggerStandaloneInstrument(draftConfig, rootFreq)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-slate-950 font-bold text-xs shadow-md shadow-violet-500/20"
            >
              <Volume2 className="w-4 h-4" />
              <span>악기 단독 시연</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 font-bold text-xs"
            >
              <Save className="w-4 h-4" />
              <span>내 악기 프리셋 저장</span>
            </button>
          </div>
        </div>

        {saveNotice && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
            <BookmarkCheck className="w-4 h-4" />
            <span>{saveNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">저장할 악기 프리셋 이름</label>
            <input
              type="text"
              value={draftName}
              onChange={(e) => {
                setDraftName(e.target.value);
                setDraftConfig((c) => ({ ...c, name: e.target.value }));
              }}
              className="w-full bg-slate-950 border border-slate-700 focus:border-violet-400 rounded-xl px-3 py-2 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">기본 악기 모델 선택</label>
            <select
              value={draftConfig.model}
              onChange={(e) => {
                const nextModel = e.target.value as InstrumentModel;
                const next = { ...draftConfig, model: nextModel };
                setDraftConfig(next);
                audioEngine.triggerStandaloneInstrument(next, rootFreq);
              }}
              className="w-full bg-slate-950 border border-violet-500/40 rounded-xl px-3 py-2 text-xs text-violet-200 outline-none"
            >
              {(Object.keys(INSTRUMENT_MODEL_LABELS) as InstrumentModel[]).map((m) => (
                <option key={m} value={m}>
                  {INSTRUMENT_MODEL_LABELS[m]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">스택 시 음정 간격 (하모니)</label>
            <select
              value={draftConfig.semitoneOffset}
              onChange={(e) => {
                const semi = parseInt(e.target.value, 10);
                const next = { ...draftConfig, semitoneOffset: semi };
                setDraftConfig(next);
                audioEngine.triggerStandaloneInstrument(next, rootFreq);
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-fuchsia-200 outline-none"
            >
              {SEMITONE_INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 bg-slate-950/70 p-3.5 rounded-xl border border-slate-800">
          <KnobSlider
            label="기본 볼륨"
            value={draftConfig.volume}
            min={0.1}
            max={1}
            step={0.01}
            accent="violet"
            onChange={(v) => setDraftConfig((c) => ({ ...c, volume: v }))}
          />
          <KnobSlider
            label="옥타브"
            value={draftConfig.octave}
            min={-2}
            max={2}
            step={1}
            accent="violet"
            formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)} oct`}
            onChange={(v) => setDraftConfig((c) => ({ ...c, octave: v }))}
          />
          <KnobSlider
            label="배음 밝기"
            value={draftConfig.timbre}
            min={0.05}
            max={1}
            step={0.01}
            accent="violet"
            onChange={(v) => setDraftConfig((c) => ({ ...c, timbre: v }))}
          />
          <KnobSlider
            label="어택 속도"
            value={draftConfig.attack}
            min={0.002}
            max={0.45}
            step={0.005}
            unit="s"
            accent="violet"
            onChange={(v) => setDraftConfig((c) => ({ ...c, attack: v }))}
          />
          <KnobSlider
            label="울림 길이"
            value={draftConfig.decay}
            min={0.08}
            max={2.8}
            step={0.02}
            unit="s"
            accent="violet"
            onChange={(v) => setDraftConfig((c) => ({ ...c, decay: v }))}
          />
          <KnobSlider
            label="스택 시 딜레이"
            value={draftConfig.delaySec}
            min={0}
            max={0.4}
            step={0.005}
            accent="fuchsia"
            formatValue={(v) => `${Math.round(v * 1000)}ms`}
            onChange={(v) => setDraftConfig((c) => ({ ...c, delaySec: v }))}
          />
        </div>
      </section>

      {/* SAVED & BUILT-IN INSTRUMENT PRESET BANK */}
      <section className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2.5 border-b border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-white">
              악기 프리셋 보관함 ({presets.length}개)
            </h3>
            <p className="text-[11px] text-slate-400">
              원하는 악기 프리셋을 단독으로 들어보고, 마음에 들면 [현재 사운드 스택에 쌓기]를 눌러 여러 개를 조합하세요.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>JSON 백업</span>
            </button>

            <label className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-emerald-400" />
              <span>JSON 불러오기</span>
              <input
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {presets.map((preset) => (
            <div
              key={preset.id}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition-all ${
                preset.isCustom
                  ? 'bg-emerald-950/15 border-emerald-500/35 hover:border-emerald-400/60'
                  : 'bg-slate-950/80 border-slate-800 hover:border-violet-500/40'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white">{preset.name}</span>
                    {preset.isCustom && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        내 프리셋
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-violet-500/15 text-violet-300">
                    {INSTRUMENT_SHORT_BADGE[preset.config.model]}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">{preset.description}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => audioEngine.triggerStandaloneInstrument(preset.config, rootFreq)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-violet-400" />
                    <span>단독 청음</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => loadPresetIntoEditor(preset)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-300"
                  >
                    편집기로 불러오기
                  </button>

                  {preset.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomPreset(preset.id)}
                      title="저장된 프리셋 삭제"
                      className="p-1 rounded-lg bg-slate-900 hover:bg-rose-950/60 border border-slate-800 text-slate-400 hover:text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onAddPresetToStack(preset)}
                  className="flex items-center gap-1 px-3 py-1 rounded-lg bg-violet-500/25 hover:bg-violet-500/35 border border-violet-400/50 text-violet-200 text-[11px] font-bold"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>현재 스택에 쌓기</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
