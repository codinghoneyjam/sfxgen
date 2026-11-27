import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Flame,
  Play,
  Redo2,
  Save,
  Shuffle,
  Sliders,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import {
  CHORD_LABELS,
  DEFAULT_INSTRUMENT_PRESETS,
  PRESET_PATCHES,
} from './constants';
import {
  InstrumentLayer,
  SavedInstrumentPreset,
  SavedSfxPreset,
  SoloTarget,
  SoundBlockTemplate,
  StudioMode,
  SynthPatch,
} from './types';
import { audioEngine } from './services/audioEngine';
import { checkAiHealth, generateCyberPatchWithAI } from './services/geminiService';
import { generateLocalPatch } from './services/localPatchGenerator';
import {
  clonePatch,
  normalizeInstrumentPresets,
  normalizePatch,
  normalizeSavedSfxPresets,
} from './lib/patch';
import { KnobSlider } from './components/KnobSlider';
import {
  CompactScopeTelemetry,
  SmartXYMorphPad,
  XYPadTarget,
} from './components/Visualizer';
import { PlayableKeyboard } from './components/PlayableKeyboard';
import { SoundBlockPalette } from './components/SoundBlockPalette';
import { FusionStage } from './components/FusionStage';
import { InstrumentPresetStudio } from './components/InstrumentPresetStudio';

const STORAGE_KEY_INST = 'cybersfx_mk7_custom_inst_presets';
const STORAGE_KEY_SFX = 'cybersfx_mk7_custom_sfx_presets';
const STORAGE_KEY_DRAFT = 'cybersfx_mk7_draft_patch';

function loadFromStorage<T,>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveToStorage<T,>(key: string, data: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Ignore storage quota / sandbox restrictions gracefully
  }
}

function loadDraftPatch(): SynthPatch | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_DRAFT);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { patch?: unknown } | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.patch) return null;
    return normalizePatch(parsed.patch);
  } catch {
    return null;
  }
}

// Fix: Replace truncated App.tsx with clean Single-Sound Combiner & Drag-and-Drop 2D Studio
export function App() {
  const [studioMode, setStudioMode] = useState<StudioMode>('single');
  const [patch, setPatch] = useState<SynthPatch>(() => {
    const draft = loadDraftPatch();
    return draft ?? clonePatch(PRESET_PATCHES[4]);
  });
  const [draftRestored, setDraftRestored] = useState<boolean>(() => loadDraftPatch() !== null);
  const [soloTarget, setSoloTarget] = useState<SoloTarget>(null);
  const [showAdvancedDrawer, setShowAdvancedDrawer] = useState(false);
  const [isCustomInstModalOpen, setIsCustomInstModalOpen] = useState(false);

  const [customInstPresets, setCustomInstPresets] = useState<SavedInstrumentPreset[]>(() =>
    normalizeInstrumentPresets(loadFromStorage<unknown>(STORAGE_KEY_INST, []))
  );
  const [savedSfxPresets, setSavedSfxPresets] = useState<SavedSfxPreset[]>(() =>
    normalizeSavedSfxPresets(loadFromStorage<unknown>(STORAGE_KEY_SFX, []))
  );

  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiHealth, setAiHealth] = useState<{ ok: boolean; authOk: boolean; message: string } | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Undo/redo history and save dialog state
  const patchRef = useRef(patch);
  const soloTargetRef = useRef(soloTarget);
  const historyRef = useRef<SynthPatch[]>([]);
  const futureRef = useRef<SynthPatch[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveDraft, setSaveDraft] = useState({ name: '', tags: '', overwriteId: '' });

  useEffect(() => {
    patchRef.current = patch;
  }, [patch]);

  useEffect(() => {
    soloTargetRef.current = soloTarget;
  }, [soloTarget]);

  const commitPatch = useCallback(
    (updater: (prev: SynthPatch) => SynthPatch, options?: { trigger?: boolean; record?: boolean }) => {
      const prev = patchRef.current;
      const next = updater(prev);
      if (options?.record !== false) {
        historyRef.current = [...historyRef.current.slice(-49), prev];
        futureRef.current = [];
        setHistoryVersion((v) => v + 1);
      }
      patchRef.current = next;
      setPatch(next);
      if (options?.trigger) {
        audioEngine.triggerLive(next, 0, soloTargetRef.current);
      }
      return next;
    },
    []
  );

  const handleUndo = useCallback(() => {
    const previous = historyRef.current.pop();
    if (!previous) return;
    futureRef.current = [...futureRef.current, patchRef.current];
    patchRef.current = previous;
    setPatch(previous);
    setHistoryVersion((v) => v + 1);
  }, []);

  const handleRedo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    historyRef.current = [...historyRef.current.slice(-49), patchRef.current];
    patchRef.current = next;
    setPatch(next);
    setHistoryVersion((v) => v + 1);
  }, []);

  const allInstrumentPresets = [...customInstPresets, ...DEFAULT_INSTRUMENT_PRESETS];

  // Ref-based history; historyVersion forces a re-render when the stacks change.
  void historyVersion;
  const canUndo = historyRef.current.length > 0;
  const canRedo = futureRef.current.length > 0;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  useEffect(() => {
    saveToStorage(STORAGE_KEY_INST, customInstPresets);
  }, [customInstPresets]);

  useEffect(() => {
    saveToStorage(STORAGE_KEY_SFX, savedSfxPresets);
  }, [savedSfxPresets]);

  // Debounced draft autosave so work survives refreshes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveToStorage(STORAGE_KEY_DRAFT, { patch, savedAt: new Date().toISOString() });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [patch]);

  useEffect(() => {
    if (!saveDialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSaveDialogOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saveDialogOpen]);

  // Probe the local AI proxy once so we can fall back instantly when offline.
  useEffect(() => {
    let cancelled = false;
    checkAiHealth().then((status) => {
      if (!cancelled) setAiHealth(status);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleFire = useCallback(() => {
    audioEngine.triggerLive(patch, 0, soloTarget);
  }, [patch, soloTarget]);

  const handleBurstFire = useCallback(() => {
    audioEngine.triggerBurst(patch, soloTarget);
  }, [patch, soloTarget]);

  const handleAuditionSingle = useCallback(
    (target: SoloTarget) => {
      audioEngine.triggerLive(patch, 0, target);
    },
    [patch]
  );

  const handlePlaySemitone = useCallback(
    (semitones: number) => {
      audioEngine.triggerLive(patch, semitones * 100, soloTarget);
    },
    [patch, soloTarget]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const isEditing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (!isEditing && (e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (isEditing) return;
      if (e.code === 'Space') {
        e.preventDefault();
        audioEngine.triggerLive(patchRef.current, 0, soloTargetRef.current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const updateField = useCallback(<K extends keyof SynthPatch,>(key: K, value: SynthPatch[K]) => {
    setPatch((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleUpdateInstrumentLayer = useCallback(
    (id: string, partial: Partial<InstrumentLayer>) => {
      setPatch((prev) => ({
        ...prev,
        instrumentLayers: prev.instrumentLayers.map((l) =>
          l.id === id ? { ...l, ...partial } : l
        ),
      }));
    },
    []
  );

  const applyBlockToPatch = useCallback(
    (block: SoundBlockTemplate, delaySec: number, volume: number, forceSingle: boolean) => {
      setSoloTarget(null);
      commitPatch((prev) => {
        let next: SynthPatch;

        if (forceSingle) {
          const baseClean: SynthPatch = {
            ...prev,
            name: `${block.name} (단일음 조합)`,
            description: `${block.name} 원음 하나만으로 화음·스트럼·아르페지오를 조합한 사운드`,
            transientEnabled: false,
            coreEnabled: false,
            noiseEnabled: false,
            transientDelay: 0,
            coreDelay: 0,
            noiseDelay: 0,
            instrumentLayers: [],
          };

          if (block.kind === 'transient' && block.transientPatch) {
            next = {
              ...baseClean,
              transientEnabled: true,
              transientType: block.transientPatch.transientType,
              transientPitch: block.transientPatch.transientPitch,
              transientReso: block.transientPatch.transientReso,
              transientMix: volume,
              duration: block.transientPatch.duration,
            };
          } else if (block.kind === 'core' && block.corePatch) {
            next = {
              ...baseClean,
              coreEnabled: true,
              tonalMix: volume,
              waveform: block.corePatch.waveform,
              startFreq: block.corePatch.startFreq,
              endFreq: block.corePatch.endFreq,
              pitchCurve: block.corePatch.pitchCurve,
              fmRatio: block.corePatch.fmRatio,
              fmDepth: block.corePatch.fmDepth,
              subMix: block.corePatch.subMix,
              duration: block.corePatch.duration,
              drive: block.corePatch.drive,
            };
          } else if (block.kind === 'noise' && block.noisePatch) {
            next = {
              ...baseClean,
              noiseEnabled: true,
              noiseMix: volume,
              noiseType: block.noisePatch.noiseType,
              filterType: block.noisePatch.filterType,
              filterCurve: block.noisePatch.filterCurve,
              filterStart: block.noisePatch.filterStart,
              filterEnd: block.noisePatch.filterEnd,
              filterQ: block.noisePatch.filterQ,
              noiseAttack: block.noisePatch.noiseAttack,
              noiseDecay: block.noisePatch.noiseDecay,
              duration: Math.max(0.35, block.noisePatch.noiseAttack + block.noisePatch.noiseDecay),
            };
          } else if (block.kind === 'instrument' && block.instrumentConfig) {
            const singleInst: InstrumentLayer = {
              ...block.instrumentConfig,
              id: `single-inst-${Date.now()}`,
              enabled: true,
              volume,
              delaySec: 0,
            };
            next = {
              ...baseClean,
              startFreq: 220,
              endFreq: 220,
              duration: Math.max(0.6, singleInst.decay),
              instrumentLayers: [singleInst],
            };
          } else {
            next = baseClean;
          }
        } else {
          next = {
            ...prev,
            instrumentLayers: prev.instrumentLayers.map((l) => ({ ...l })),
          };

          if (block.kind === 'transient' && block.transientPatch) {
            next.transientEnabled = true;
            next.transientType = block.transientPatch.transientType;
            next.transientPitch = block.transientPatch.transientPitch;
            next.transientReso = block.transientPatch.transientReso;
            next.transientDelay = delaySec;
            next.transientMix = volume;
          } else if (block.kind === 'core' && block.corePatch) {
            next.coreEnabled = true;
            next.waveform = block.corePatch.waveform;
            next.startFreq = block.corePatch.startFreq;
            next.endFreq = block.corePatch.endFreq;
            next.pitchCurve = block.corePatch.pitchCurve;
            next.fmRatio = block.corePatch.fmRatio;
            next.fmDepth = block.corePatch.fmDepth;
            next.subMix = block.corePatch.subMix;
            next.coreDelay = delaySec;
            next.tonalMix = volume;
          } else if (block.kind === 'noise' && block.noisePatch) {
            next.noiseEnabled = true;
            next.noiseType = block.noisePatch.noiseType;
            next.filterType = block.noisePatch.filterType;
            next.filterCurve = block.noisePatch.filterCurve;
            next.filterStart = block.noisePatch.filterStart;
            next.filterEnd = block.noisePatch.filterEnd;
            next.filterQ = block.noisePatch.filterQ;
            next.noiseAttack = block.noisePatch.noiseAttack;
            next.noiseDecay = block.noisePatch.noiseDecay;
            next.noiseDelay = delaySec;
            next.noiseMix = volume;
          } else if (block.kind === 'instrument' && block.instrumentConfig) {
            const newLayer: InstrumentLayer = {
              ...block.instrumentConfig,
              id: `stage-inst-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              enabled: true,
              delaySec,
              volume,
            };
            next.instrumentLayers = [...next.instrumentLayers.slice(-4), newLayer];
          }
        }

        return next;
      }, { trigger: true });
    },
    [commitPatch]
  );

  const handlePaletteBlockClick = useCallback(
    (block: SoundBlockTemplate) => {
      if (studioMode === 'single') {
        applyBlockToPatch(block, 0, 0.9, true);
        showToast(`[${block.name}] 단일 음으로 전환되었습니다!`);
      } else {
        const stagger = Math.min(0.24, patch.instrumentLayers.length * 0.045);
        applyBlockToPatch(block, stagger, 0.82, false);
        showToast(`[${block.name}] 블록을 캔버스에 추가했습니다!`);
      }
    },
    [studioMode, applyBlockToPatch, patch.instrumentLayers.length, showToast]
  );

  const handleStageDropBlock = useCallback(
    (block: SoundBlockTemplate, delaySec: number, volume: number) => {
      applyBlockToPatch(block, delaySec, volume, studioMode === 'single');
      showToast(
        studioMode === 'single'
          ? `[${block.name}] 단일 음으로 교체했습니다!`
          : `[${block.name}] 블록을 +${Math.round(delaySec * 1000)}ms 위치에 배치했습니다!`
      );
    },
    [studioMode, applyBlockToPatch, showToast]
  );

  const handleMoveStageNode = useCallback(
    (uid: string, delaySec: number, volume: number, trigger: boolean) => {
      commitPatch((prev) => {
        const next = { ...prev };
        if (uid === 'weapon-transient') {
          next.transientDelay = delaySec;
          next.transientMix = volume;
        } else if (uid === 'weapon-core') {
          next.coreDelay = delaySec;
          next.tonalMix = volume;
        } else if (uid === 'weapon-noise') {
          next.noiseDelay = delaySec;
          next.noiseMix = volume;
        } else if (uid.startsWith('inst-')) {
          const instId = uid.replace('inst-', '');
          next.instrumentLayers = prev.instrumentLayers.map((l) =>
            l.id === instId ? { ...l, delaySec, volume } : l
          );
        }
        return next;
      }, { trigger, record: trigger });
    },
    [commitPatch]
  );

  const handleRemoveStageNode = useCallback((uid: string) => {
    commitPatch((prev) => {
      const next = { ...prev };
      if (uid === 'weapon-transient') next.transientEnabled = false;
      else if (uid === 'weapon-core') next.coreEnabled = false;
      else if (uid === 'weapon-noise') next.noiseEnabled = false;
      else if (uid.startsWith('inst-')) {
        const instId = uid.replace('inst-', '');
        next.instrumentLayers = prev.instrumentLayers.filter((l) => l.id !== instId);
      }
      return next;
    });
  }, [commitPatch]);

  const handleSimplifyToSingleNode = useCallback(
    (uid: string) => {
      setStudioMode('single');
      setSoloTarget(null);
      commitPatch((prev) => {
        const keepTransient = uid === 'weapon-transient';
        const keepCore = uid === 'weapon-core';
        const keepNoise = uid === 'weapon-noise';
        const keepInstId = uid.startsWith('inst-') ? uid.replace('inst-', '') : null;

        const next: SynthPatch = {
          ...prev,
          transientEnabled: keepTransient,
          coreEnabled: keepCore,
          noiseEnabled: keepNoise,
          transientDelay: 0,
          coreDelay: 0,
          noiseDelay: 0,
          instrumentLayers: keepInstId
            ? prev.instrumentLayers
                .filter((l) => l.id === keepInstId)
                .map((l) => ({ ...l, delaySec: 0, enabled: true }))
            : [],
        };
        return next;
      }, { trigger: true });
      showToast('선택한 소리 1개만 남기고 단일음 조합 모드로 전환했습니다!');
    },
    [commitPatch, showToast]
  );

  const handleClearAllBlocks = useCallback(() => {
    commitPatch((prev) => ({
      ...prev,
      transientEnabled: false,
      coreEnabled: false,
      noiseEnabled: false,
      instrumentLayers: [],
    }));
    showToast('캔버스를 비웠습니다. 왼쪽 블록을 드래그해서 새로 조합해보세요!');
  }, [commitPatch, showToast]);

  const handleSwitchStudioMode = (mode: StudioMode) => {
    setStudioMode(mode);
    if (mode === 'single') {
      const activeCount =
        (patch.transientEnabled && patch.transientType !== 'none' ? 1 : 0) +
        (patch.coreEnabled ? 1 : 0) +
        (patch.noiseEnabled ? 1 : 0) +
        patch.instrumentLayers.filter((l) => l.enabled).length;
      if (activeCount === 0) {
        commitPatch(() => clonePatch(PRESET_PATCHES[4]), { trigger: true });
      }
    }
  };

  const selectFullPreset = (preset: SynthPatch) => {
    const cloned: SynthPatch = {
      ...preset,
      instrumentLayers: preset.instrumentLayers.map((l) => ({ ...l })),
    };
    const activeCount =
      (cloned.transientEnabled && cloned.transientType !== 'none' ? 1 : 0) +
      (cloned.coreEnabled ? 1 : 0) +
      (cloned.noiseEnabled ? 1 : 0) +
      cloned.instrumentLayers.filter((l) => l.enabled).length;

    setStudioMode(activeCount <= 1 ? 'single' : 'multi');
    setSoloTarget(null);
    commitPatch(() => cloned, { trigger: true });
  };

  const handleOpenSaveDialog = () => {
    setSaveDraft({ name: patch.name, tags: '', overwriteId: '' });
    setSaveDialogOpen(true);
  };

  const handleCommitSaveDialog = (name: string, tags: string[], overwriteId?: string) => {
    const trimmed = name.trim() || patch.name || '사이버 효과음';
    const now = new Date();
    const newEntry: SavedSfxPreset = {
      id: overwriteId ?? `sfx-${now.getTime()}`,
      savedAt: now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }),
      savedAtIso: now.toISOString(),
      tags,
      patch: clonePatch({ ...patch, name: trimmed }),
    };
    setSavedSfxPresets((prev) =>
      overwriteId ? prev.map((item) => (item.id === overwriteId ? newEntry : item)) : [newEntry, ...prev]
    );
    setSaveDialogOpen(false);
    showToast(
      overwriteId
        ? `"${trimmed}" 프리셋을 덮어썼습니다!`
        : `"${trimmed}" 효과음이 내 프리셋에 저장되었습니다!`
    );
  };

  const handleSaveLayerAsInstrumentPreset = useCallback(
    (layer: InstrumentLayer) => {
      const saved: SavedInstrumentPreset = {
        id: `custom-inst-${Date.now()}`,
        name: layer.name.trim() || '커스텀 악기',
        categoryLabel: '내 저장 악기',
        description: `${layer.octave >= 0 ? `+${layer.octave}` : layer.octave}옥타브 설정 커스텀 악기 블록`,
        isCustom: true,
        config: {
          name: layer.name.trim() || '커스텀 악기',
          model: layer.model,
          volume: layer.volume,
          octave: layer.octave,
          semitoneOffset: layer.semitoneOffset,
          attack: layer.attack,
          decay: layer.decay,
          timbre: layer.timbre,
          delaySec: 0,
        },
      };
      setCustomInstPresets((prev) => [saved, ...prev]);
      showToast(`"${saved.name}" 블록이 왼쪽 팔레트에 저장되었습니다!`);
    },
    [showToast]
  );

  const handleMutateVariation = () => {
    const jitter = (v: number, pct: number, min: number, max: number) => {
      const delta = 1 + (Math.random() * 2 - 1) * pct;
      return Math.max(min, Math.min(max, v * delta));
    };
    const mutated: SynthPatch = {
      ...patch,
      name: patch.name.includes('(변이)') ? patch.name : `${patch.name} (변이)`,
      startFreq: jitter(patch.startFreq, 0.12, 30, 4000),
      endFreq: jitter(patch.endFreq, 0.12, 20, 4000),
      fmDepth: jitter(patch.fmDepth, 0.2, 0, 2500),
      filterEnd: jitter(patch.filterEnd, 0.18, 60, 12000),
      transientPitch: jitter(patch.transientPitch, 0.12, 60, 2400),
      instrumentLayers: patch.instrumentLayers.map((l) => ({
        ...l,
        timbre: Number(jitter(l.timbre, 0.15, 0.1, 1).toFixed(2)),
      })),
    };
    commitPatch(() => mutated, { trigger: true });
  };

  const handleMorphXY = useCallback(
    (pad: XYPadTarget, normX: number, normY: number, triggerSound: boolean) => {
      commitPatch((prev) => {
        let next: SynthPatch = prev;
        if (pad === 'timbre') {
          next = {
            ...prev,
            filterEnd: Math.round(60 + normX * (12000 - 60)),
            transientPitch:
              !prev.noiseEnabled && prev.transientEnabled
                ? Math.round(80 + normX * 2000)
                : prev.transientPitch,
            fmDepth: Math.round(normY * 2200),
            drive: Number(Math.min(0.95, 0.05 + normY * 0.78).toFixed(2)),
          };
        } else if (pad === 'harmony') {
          next = {
            ...prev,
            harmonicSpread: Number(normY.toFixed(2)),
            instrumentLayers: prev.instrumentLayers.map((l) => ({
              ...l,
              volume: Number(Math.max(0.1, normX).toFixed(2)),
              timbre: Number(Math.max(0.1, normY).toFixed(2)),
            })),
          };
        } else if (pad === 'chrono') {
          next = {
            ...prev,
            arpRateHz: Math.round(4 + normX * 44),
            reverbMix: Number((normY * 0.85).toFixed(2)),
            combDelayMs: Math.round(4 + normY * 42),
          };
        }

        return next;
      }, { trigger: triggerSound, record: false });
    },
    [commitPatch]
  );

  const handleFocusFrequencyZone = useCallback(
    (minHz: number, maxHz: number, label: string) => {
      commitPatch((prev) => {
        const centerHz = Math.round(Math.sqrt(minHz * maxHz));
        const next: SynthPatch = {
          ...prev,
          filterStart: Math.max(60, Math.min(12000, Math.round(minHz * 1.1))),
          filterEnd: Math.max(60, Math.min(12000, Math.round(maxHz * 0.92))),
          subWeightDb: maxHz <= 250 ? 7 : 0,
          midBiteDb: minHz >= 800 && maxHz <= 2600 ? 6 : 1,
          airShimmerDb: minHz >= 2500 ? 7 : 1,
          transientPitch:
            prev.transientEnabled && prev.transientType !== 'none' && studioMode === 'single'
              ? Math.max(65, Math.min(2400, centerHz))
              : prev.transientPitch,
        };
        return next;
      }, { trigger: true });
      showToast(`[${label}] 주파수 질감을 강조했습니다!`);
    },
    [commitPatch, studioMode, showToast]
  );

  // Fix: Classify 4xx/429/5xx and malformed AI responses gracefully
  const applyGeneratedPatch = (generated: SynthPatch): SynthPatch => {
    const safe = normalizePatch(generated);
    const count =
      (safe.transientEnabled ? 1 : 0) +
      (safe.coreEnabled ? 1 : 0) +
      (safe.noiseEnabled ? 1 : 0) +
      safe.instrumentLayers.length;
    setStudioMode(count <= 1 ? 'single' : 'multi');
    setSoloTarget(null);
    commitPatch(() => safe, { trigger: true });
    return safe;
  };

  const handleGenerateAI = async (promptText: string) => {
    const query = promptText.trim();
    if (!query || isGeneratingAI) return;
    setAiError(null);

    // If the proxy is known to be down or unauthenticated, skip the slow
    // retry loop and generate locally right away.
    if (aiHealth && (!aiHealth.ok || !aiHealth.authOk)) {
      const fallback = applyGeneratedPatch(generateLocalPatch(query));
      setAiError(`AI 서버를 사용할 수 없어 로컬 생성기로 대체했습니다. (${aiHealth.message})`);
      showToast(`로컬 생성기로 "${fallback.name}"을(를) 만들었습니다.`);
      return;
    }

    setIsGeneratingAI(true);
    try {
      const generated = await generateCyberPatchWithAI(query);
      const safe = applyGeneratedPatch(generated);
      showToast(`AI가 "${safe.name}" 사운드를 생성했습니다!`);
    } catch (err: unknown) {
      const msg = String((err as { message?: string })?.message || '').toLowerCase();
      if (msg.includes('429') || msg.includes('quota') || msg.includes('exhausted')) {
        setAiError('API 요청 한도가 일시 초과되었습니다. 잠시 후 다시 시도해 주세요.');
      } else if (msg.includes('401') || msg.includes('403') || msg.includes('api key')) {
        setAiError('API 인증 오류가 발생했습니다. 설정을 확인해 주세요.');
      } else if (msg.includes('malformed') || msg.includes('empty_ai_response')) {
        setAiError('AI 응답을 해석할 수 없습니다. 다른 표현으로 시도해 주세요.');
      } else {
        setAiError('서버 통신 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
      }

      // Never leave the user empty-handed: generate a deterministic local patch.
      try {
        const fallback = applyGeneratedPatch(generateLocalPatch(query));
        showToast(`AI 연결 실패 — 로컬 생성기로 "${fallback.name}"을(를) 만들었습니다.`);
      } catch {
        // Keep the classified AI error visible if even local generation fails.
      }
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const handleExportWav = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const rendered = await audioEngine.renderOfflineBuffer(patch, soloTarget);
      const wavBlob = audioEngine.encodeWavBlob(rendered);
      const url = URL.createObjectURL(wavBlob);
      const safeName = patch.name
        .replace(/[^\w가-힣\s-]/g, '')
        .trim()
        .replace(/\s+/g, '_');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName || 'cybersfx_sound'}.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Floating Toast */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-emerald-950/95 border border-emerald-400/60 text-emerald-200 text-xs font-semibold shadow-2xl">
          {toastMsg}
        </div>
      )}

      {/* Clean Top Bar */}
      <header className="sticky top-0 z-30 border-b border-cyan-500/20 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
              <Zap className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-mono font-bold text-base tracking-wider text-white">
                  CYBERSFX // STUDIO
                </h1>
                <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  단일음 조합 & 드래그 합성
                </span>
              </div>
              <input
                type="text"
                value={patch.name}
                aria-label="현재 사운드 이름"
                onChange={(e) => updateField('name', e.target.value)}
                className="bg-transparent text-xs text-slate-300 hover:text-white focus:text-cyan-300 focus:outline-none w-64 sm:w-80"
              />
            </div>
          </div>

          {/* Essential Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleFire}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-sm shadow-lg shadow-cyan-500/20 active:scale-95 transition-all"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>발사 / 듣기</span>
              <span className="hidden sm:inline font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-950/25 text-slate-950">
                SPACE
              </span>
            </button>

            <button
              type="button"
              onClick={handleBurstFire}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/35 text-amber-300 text-xs font-semibold"
            >
              <Flame className="w-4 h-4" />
              <span>3연발</span>
            </button>

            <button
              type="button"
              onClick={handleMutateVariation}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold"
            >
              <Shuffle className="w-4 h-4 text-emerald-400" />
              <span>살짝 변형</span>
            </button>

            <div className="flex items-center gap-1 rounded-xl bg-slate-900 border border-slate-700 p-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo}
                title="실행 취소 (Ctrl+Z)"
                aria-label="실행 취소"
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={!canRedo}
                title="다시 실행 (Ctrl+Shift+Z)"
                aria-label="다시 실행"
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenSaveDialog}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/50 text-violet-200 text-xs font-bold"
            >
              <Save className="w-4 h-4" />
              <span>저장</span>
            </button>

            <button
              type="button"
              onClick={handleExportWav}
              disabled={isExporting}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? '추출중...' : 'WAV 다운'}</span>
            </button>
          </div>
        </div>
      </header>

      {draftRestored && (
        <div className="border-b border-cyan-500/20 bg-cyan-500/10">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center gap-2 text-xs text-cyan-200">
            <span className="font-semibold">이전 작업 내용을 자동으로 복원했습니다.</span>
            <button
              type="button"
              onClick={() => setDraftRestored(false)}
              className="px-2 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 font-semibold"
            >
              이어서 작업
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftRestored(false);
                commitPatch(() => clonePatch(PRESET_PATCHES[4]), { trigger: true });
              }}
              className="px-2 py-1 rounded-md bg-slate-900/70 hover:bg-slate-800 border border-slate-700 text-slate-300"
            >
              기본값으로 시작
            </button>
          </div>
        </div>
      )}

      {/* Streamlined 2-Column Studio Body */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (4 cols): Draggable Sound Blocks & Presets */}
        <div className="lg:col-span-4">
          <SoundBlockPalette
            studioMode={studioMode}
            activePatchName={patch.name}
            customInstPresets={customInstPresets}
            savedSfxPresets={savedSfxPresets}
            onApplyOrAddBlock={handlePaletteBlockClick}
            onSelectFullPreset={selectFullPreset}
            onDeleteSavedSfx={(id) =>
              setSavedSfxPresets((prev) => prev.filter((item) => item.id !== id))
            }
            onDeleteCustomInst={(id) =>
              setCustomInstPresets((prev) => prev.filter((item) => item.id !== id))
            }
            onOpenCustomInstModal={() => setIsCustomInstModalOpen(true)}
            onGenerateAI={handleGenerateAI}
            isGeneratingAI={isGeneratingAI}
            aiError={aiError}
          />
        </div>

        {/* RIGHT COLUMN (8 cols): Clean Fusion Stage + XY Pad & Frequency Feel */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {/* 1. Primary Single-Sound Combiner OR 2D Drag & Drop Stage */}
          <FusionStage
            studioMode={studioMode}
            patch={patch}
            onSwitchMode={handleSwitchStudioMode}
            onDropBlock={handleStageDropBlock}
            onMoveStageNode={handleMoveStageNode}
            onRemoveStageNode={handleRemoveStageNode}
            onAuditionSingle={handleAuditionSingle}
            onSimplifyToSingleNode={handleSimplifyToSingleNode}
            onClearAllBlocks={handleClearAllBlocks}
            onUpdatePatch={updateField}
            onUpdateInstrumentLayer={handleUpdateInstrumentLayer}
            onSaveLayerAsPreset={handleSaveLayerAsInstrumentPreset}
            onFire={handleFire}
          />

          {/* 2. Tactile Control Row: Smart XY Morph Pad + Perceptual Frequency Monitor */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-5">
              <SmartXYMorphPad
                patch={patch}
                onMorphXY={handleMorphXY}
                onReleaseTrigger={handleFire}
              />
            </div>

            <div className="xl:col-span-7">
              <CompactScopeTelemetry
                patch={patch}
                soloTarget={soloTarget}
                onClearSolo={() => setSoloTarget(null)}
                onFocusFrequencyZone={handleFocusFrequencyZone}
              />
            </div>
          </div>

          {/* 3. Optional Collapsible Drawer: Playable Keyboard & Fine FX */}
          <div className="bg-slate-900/70 border border-slate-800/90 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvancedDrawer((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-900 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-cyan-400" />
                <span>음정 건반 연주 & 세부 이펙트 조절 (필요할 때만 펼치기)</span>
              </div>
              {showAdvancedDrawer ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showAdvancedDrawer && (
              <div className="p-4 pt-2 border-t border-slate-800 flex flex-col gap-4">
                <PlayableKeyboard
                  onPlaySemitone={handlePlaySemitone}
                  stackSummary={studioMode === 'single' ? '단일 음 집중 모드' : '멀티 블록 합성 모드'}
                  chordLabel={CHORD_LABELS[patch.chordType]}
                />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <KnobSlider
                    label="사이버 왜곡 (Drive)"
                    value={patch.drive}
                    min={0}
                    max={1}
                    step={0.01}
                    accent="rose"
                    onChange={(v) => updateField('drive', v)}
                  />
                  <KnobSlider
                    label="디지털 거칠기 (Crush)"
                    value={patch.crush}
                    min={0}
                    max={1}
                    step={0.01}
                    accent="amber"
                    onChange={(v) => updateField('crush', v)}
                  />
                  <KnobSlider
                    label="EMP 파동 떨림 (LFO)"
                    value={patch.lfoDepth}
                    min={0}
                    max={1}
                    step={0.01}
                    accent="cyan"
                    onChange={(v) => updateField('lfoDepth', v)}
                  />
                  <KnobSlider
                    label="금속 관 공명 (Comb)"
                    value={patch.combDelayMs}
                    min={2}
                    max={65}
                    step={1}
                    unit="ms"
                    accent="emerald"
                    onChange={(v) => updateField('combDelayMs', v)}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {saveDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="효과음 프리셋 저장"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSaveDialogOpen(false);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const tags = saveDraft.tags
                .split(',')
                .map((tag) => tag.trim())
                .filter(Boolean)
                .slice(0, 8);
              handleCommitSaveDialog(saveDraft.name, tags, saveDraft.overwriteId || undefined);
            }}
            className="bg-slate-900 border border-violet-500/40 rounded-2xl w-full max-w-md p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
              <h2 className="text-base font-bold text-white">효과음 프리셋 저장</h2>
              <button
                type="button"
                onClick={() => setSaveDialogOpen(false)}
                aria-label="닫기"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label htmlFor="save-sfx-name" className="block text-xs font-semibold text-slate-300 mb-1">
              이름
            </label>
            <input
              id="save-sfx-name"
              autoFocus
              value={saveDraft.name}
              maxLength={60}
              onChange={(e) => setSaveDraft((d) => ({ ...d, name: e.target.value }))}
              className="w-full mb-4 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-violet-400"
            />

            <label htmlFor="save-sfx-tags" className="block text-xs font-semibold text-slate-300 mb-1">
              태그 (쉼표로 구분)
            </label>
            <input
              id="save-sfx-tags"
              value={saveDraft.tags}
              maxLength={120}
              placeholder="검, 마법, 보스"
              onChange={(e) => setSaveDraft((d) => ({ ...d, tags: e.target.value }))}
              className="w-full mb-4 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-violet-400"
            />

            <label htmlFor="save-sfx-overwrite" className="block text-xs font-semibold text-slate-300 mb-1">
              기존 프리셋에 덮어쓰기
            </label>
            <select
              id="save-sfx-overwrite"
              value={saveDraft.overwriteId}
              onChange={(e) => {
                const id = e.target.value;
                const target = savedSfxPresets.find((item) => item.id === id);
                setSaveDraft((d) => ({
                  ...d,
                  overwriteId: id,
                  name: target ? target.patch.name : d.name,
                  tags: target && target.tags ? target.tags.join(', ') : d.tags,
                }));
              }}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-violet-400"
            >
              <option value="">새 프리셋으로 저장</option>
              {savedSfxPresets.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.patch.name}
                </option>
              ))}
            </select>

            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setSaveDialogOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200"
              >
                취소
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-slate-950 text-xs font-bold"
              >
                <Save className="w-4 h-4" />
                저장
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Clean Modal for Custom Instrument Preset Builder */}
      {isCustomInstModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="나만의 악기 블록 만들기"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-slate-900 border border-violet-500/40 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
              <h2 className="text-base font-bold text-white">
                나만의 커스텀 악기 블록 만들기 & 프리셋 관리
              </h2>
              <button
                type="button"
                onClick={() => setIsCustomInstModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <InstrumentPresetStudio
              presets={allInstrumentPresets}
              rootFreq={patch.startFreq}
              onSaveCustomPreset={(newPreset) => {
                setCustomInstPresets((prev) => [newPreset, ...prev]);
                showToast(`"${newPreset.name}" 블록이 왼쪽 팔레트에 추가되었습니다!`);
              }}
              onDeleteCustomPreset={(id) =>
                setCustomInstPresets((prev) => prev.filter((p) => p.id !== id))
              }
              onImportPresets={(imported) =>
                setCustomInstPresets((prev) => [...imported, ...prev])
              }
              onAddPresetToStack={(preset) => {
                applyBlockToPatch(
                  {
                    id: preset.id,
                    name: preset.name,
                    roleTag: preset.categoryLabel,
                    description: preset.description,
                    group: 'custom',
                    kind: 'instrument',
                    accent: 'violet',
                    instrumentConfig: preset.config,
                  },
                  0,
                  0.85,
                  studioMode === 'single'
                );
                setIsCustomInstModalOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
