import { PRESET_PATCHES } from '../constants';
import {
  ArpPattern,
  ChordVoicing,
  FilterCurveType,
  FilterShape,
  InstrumentLayer,
  InstrumentModel,
  NoiseColor,
  OscillatorShape,
  PitchCurveType,
  SavedInstrumentPreset,
  SavedSfxPreset,
  SynthPatch,
  TransientMode,
  WeaponCategory,
} from '../types';

const INSTRUMENT_MODELS: readonly InstrumentModel[] = [
  'cyber_cello',
  'koto_harp',
  'brass_horn',
  'crystal_bell',
  'choir_pad',
  'sub_taiko',
  'pipe_organ',
  'neon_pluck',
];

const TRANSIENT_MODES: readonly TransientMode[] = ['none', 'twang', 'metallic', 'zap', 'click'];
const WAVEFORMS: readonly OscillatorShape[] = ['sine', 'triangle', 'sawtooth', 'square'];
const PITCH_CURVES: readonly PitchCurveType[] = ['exp', 'linear', 'rise-drop', 'bounce'];
const NOISE_COLORS: readonly NoiseColor[] = ['white', 'pink', 'metallic'];
const FILTER_SHAPES: readonly FilterShape[] = ['bandpass', 'lowpass', 'highpass', 'notch'];
const FILTER_CURVES: readonly FilterCurveType[] = ['sweep', 'bell'];
const CHORD_TYPES: readonly ChordVoicing[] = [
  'single',
  'power5',
  'cyberMin7',
  'sus4Future',
  'dimTension',
  'maj9Crystal',
  'octStack',
];
const ARP_PATTERNS: readonly ArpPattern[] = ['chord', 'up', 'down', 'updown', 'random'];

const FALLBACK_LAYER: InstrumentLayer = {
  id: 'fallback-layer',
  name: '기본 악기',
  model: 'neon_pluck',
  enabled: true,
  volume: 0.8,
  octave: 0,
  semitoneOffset: 0,
  attack: 0.01,
  decay: 0.8,
  timbre: 0.8,
  delaySec: 0,
};

const clampNumber = (value: unknown, min: number, max: number, fallback: number): number => {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, num));
};

const pickEnum = <T extends string,>(value: unknown, allowed: readonly T[], fallback: T): T => {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
};

const readString = (value: unknown, fallback: string, maxLength: number): string => {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : fallback;
};

export const clonePatch = (patch: SynthPatch): SynthPatch => ({
  ...patch,
  instrumentLayers: patch.instrumentLayers.map((layer) => ({ ...layer })),
});

export const getDefaultPatch = (): SynthPatch => clonePatch(PRESET_PATCHES[4]);

export const normalizeInstrumentLayer = (
  raw: unknown,
  fallback: InstrumentLayer = FALLBACK_LAYER,
  index = 0
): InstrumentLayer => {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    id:
      typeof source.id === 'string' && source.id
        ? source.id
        : `restored-layer-${index}-${Math.random().toString(36).slice(2, 7)}`,
    name: readString(source.name, fallback.name, 60),
    model: pickEnum(source.model, INSTRUMENT_MODELS, fallback.model),
    enabled: typeof source.enabled === 'boolean' ? source.enabled : fallback.enabled,
    volume: clampNumber(source.volume, 0, 1, fallback.volume),
    octave: Math.round(clampNumber(source.octave, -2, 2, fallback.octave)),
    semitoneOffset: Math.round(
      clampNumber(source.semitoneOffset, -12, 12, fallback.semitoneOffset)
    ),
    attack: clampNumber(source.attack, 0.002, 0.45, fallback.attack),
    decay: clampNumber(source.decay, 0.08, 2.8, fallback.decay),
    timbre: clampNumber(source.timbre, 0.05, 1, fallback.timbre),
    delaySec: clampNumber(source.delaySec, 0, 0.4, fallback.delaySec),
  };
};

export const normalizePatch = (
  raw: unknown,
  fallback: SynthPatch = getDefaultPatch()
): SynthPatch => {
  const base = clonePatch(fallback);
  if (!raw || typeof raw !== 'object') return base;

  const source = raw as Record<string, unknown>;
  const patch: SynthPatch = { ...base };

  patch.name = readString(source.name, base.name, 80);
  patch.description =
    typeof source.description === 'string'
      ? source.description.slice(0, 240)
      : base.description;
  patch.category = pickEnum(
    source.category,
    Object.values(WeaponCategory) as WeaponCategory[],
    base.category
  );

  patch.transientEnabled =
    typeof source.transientEnabled === 'boolean'
      ? source.transientEnabled
      : base.transientEnabled;
  patch.coreEnabled =
    typeof source.coreEnabled === 'boolean' ? source.coreEnabled : base.coreEnabled;
  patch.noiseEnabled =
    typeof source.noiseEnabled === 'boolean' ? source.noiseEnabled : base.noiseEnabled;
  patch.transientDelay = clampNumber(
    source.transientDelay,
    0,
    0.35,
    base.transientDelay ?? 0
  );
  patch.noiseDelay = clampNumber(source.noiseDelay, 0, 0.35, base.noiseDelay ?? 0);

  patch.duration = clampNumber(source.duration, 0.08, 3.2, base.duration);
  patch.attack = clampNumber(source.attack, 0.001, 0.8, base.attack);
  patch.punch = clampNumber(source.punch, 0, 1, base.punch);
  patch.coreDelay = clampNumber(source.coreDelay, 0, 0.35, base.coreDelay);

  patch.transientType = pickEnum(source.transientType, TRANSIENT_MODES, base.transientType);
  patch.transientMix = clampNumber(source.transientMix, 0, 1, base.transientMix);
  patch.transientPitch = clampNumber(source.transientPitch, 60, 2400, base.transientPitch);
  patch.transientReso = clampNumber(source.transientReso, 0, 1, base.transientReso);

  patch.tonalMix = clampNumber(source.tonalMix, 0, 1, base.tonalMix);
  patch.waveform = pickEnum(source.waveform, WAVEFORMS, base.waveform);
  patch.startFreq = clampNumber(source.startFreq, 30, 4000, base.startFreq);
  patch.endFreq = clampNumber(source.endFreq, 20, 4000, base.endFreq);
  patch.pitchCurve = pickEnum(source.pitchCurve, PITCH_CURVES, base.pitchCurve);
  patch.fmRatio = clampNumber(source.fmRatio, 0.25, 12, base.fmRatio);
  patch.fmDepth = clampNumber(source.fmDepth, 0, 2500, base.fmDepth);
  patch.subMix = clampNumber(source.subMix, 0, 1, base.subMix);

  patch.noiseMix = clampNumber(source.noiseMix, 0, 1, base.noiseMix);
  patch.noiseType = pickEnum(source.noiseType, NOISE_COLORS, base.noiseType);
  patch.filterType = pickEnum(source.filterType, FILTER_SHAPES, base.filterType);
  patch.filterCurve = pickEnum(source.filterCurve, FILTER_CURVES, base.filterCurve);
  patch.filterStart = clampNumber(source.filterStart, 60, 12000, base.filterStart);
  patch.filterEnd = clampNumber(source.filterEnd, 60, 12000, base.filterEnd);
  patch.filterQ = clampNumber(source.filterQ, 0.5, 24, base.filterQ);
  patch.noiseAttack = clampNumber(source.noiseAttack, 0.001, 0.8, base.noiseAttack);
  patch.noiseDecay = clampNumber(source.noiseDecay, 0.04, 3.0, base.noiseDecay);

  if (Array.isArray(source.instrumentLayers)) {
    patch.instrumentLayers = source.instrumentLayers
      .slice(0, 5)
      .map((layer, index) => normalizeInstrumentLayer(layer, base.instrumentLayers[index], index));
  } else {
    patch.instrumentLayers = base.instrumentLayers.map((layer) => ({ ...layer }));
  }

  patch.chordType = pickEnum(source.chordType, CHORD_TYPES, base.chordType);
  patch.arpMode = pickEnum(source.arpMode, ARP_PATTERNS, base.arpMode);
  patch.arpRateHz = clampNumber(source.arpRateHz, 4, 48, base.arpRateHz);
  patch.arpSteps = Math.round(clampNumber(source.arpSteps, 1, 12, base.arpSteps));
  patch.harmonicSpread = clampNumber(source.harmonicSpread, 0, 1, base.harmonicSpread);

  patch.subWeightDb = clampNumber(source.subWeightDb, -12, 12, base.subWeightDb);
  patch.midBiteDb = clampNumber(source.midBiteDb, -12, 12, base.midBiteDb);
  patch.airShimmerDb = clampNumber(source.airShimmerDb, -12, 12, base.airShimmerDb);

  patch.lfoRate = clampNumber(source.lfoRate, 0.5, 65, base.lfoRate);
  patch.lfoDepth = clampNumber(source.lfoDepth, 0, 1, base.lfoDepth);
  patch.drive = clampNumber(source.drive, 0, 1, base.drive);
  patch.crush = clampNumber(source.crush, 0, 1, base.crush);
  patch.combDelayMs = clampNumber(source.combDelayMs, 2, 65, base.combDelayMs);
  patch.reverbMix = clampNumber(source.reverbMix, 0, 0.85, base.reverbMix);

  return patch;
};

export const normalizeSavedSfxPresets = (raw: unknown): SavedSfxPreset[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, index) => ({
      id:
        typeof item.id === 'string' && item.id
          ? item.id
          : `sfx-restored-${index}-${Date.now()}`,
      savedAt:
        typeof item.savedAt === 'string' && item.savedAt ? item.savedAt : '복원됨',
      savedAtIso: typeof item.savedAtIso === 'string' ? item.savedAtIso : undefined,
      tags: Array.isArray(item.tags)
        ? item.tags.filter((tag): tag is string => typeof tag === 'string').slice(0, 8)
        : undefined,
      patch: normalizePatch(item.patch),
    }));
};

export const normalizeInstrumentPresets = (raw: unknown): SavedInstrumentPreset[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, index) => {
      const layer = normalizeInstrumentLayer(item.config, FALLBACK_LAYER, index);
      const config: Omit<InstrumentLayer, 'id' | 'enabled'> = {
        name: layer.name,
        model: layer.model,
        volume: layer.volume,
        octave: layer.octave,
        semitoneOffset: layer.semitoneOffset,
        attack: layer.attack,
        decay: layer.decay,
        timbre: layer.timbre,
        delaySec: layer.delaySec,
      };
      return {
        id:
          typeof item.id === 'string' && item.id
            ? item.id
            : `inst-restored-${index}-${Date.now()}`,
        name: readString(item.name, config.name, 60),
        categoryLabel: readString(item.categoryLabel, '내 저장 악기', 40),
        description: readString(item.description, '복원된 악기 프리셋', 160),
        isCustom: item.isCustom !== false,
        config,
      };
    });
};
