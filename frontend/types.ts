export type OscillatorShape = 'sine' | 'triangle' | 'sawtooth' | 'square';

export type PitchCurveType = 'exp' | 'linear' | 'rise-drop' | 'bounce';

export type NoiseColor = 'white' | 'pink' | 'metallic';

export type FilterShape = 'bandpass' | 'lowpass' | 'highpass' | 'notch';

export type FilterCurveType = 'sweep' | 'bell';

export type TransientMode = 'none' | 'twang' | 'metallic' | 'zap' | 'click';

export type InstrumentModel =
  | 'cyber_cello'
  | 'koto_harp'
  | 'brass_horn'
  | 'crystal_bell'
  | 'choir_pad'
  | 'sub_taiko'
  | 'pipe_organ'
  | 'neon_pluck';

export type ChordVoicing =
  | 'single'
  | 'power5'
  | 'cyberMin7'
  | 'sus4Future'
  | 'dimTension'
  | 'maj9Crystal'
  | 'octStack';

export type ArpPattern = 'chord' | 'up' | 'down' | 'updown' | 'random';

export type WorkspaceTab = 'stack' | 'instruments' | 'harmony_xy' | 'deep_synth';

// Fix: Define StudioMode and SoundBlockTemplate used by SoundBlockPalette, FusionStage, and App
export type StudioMode = 'single' | 'multi';

export type SoloTarget =
  | null
  | { kind: 'transient' }
  | { kind: 'core' }
  | { kind: 'noise' }
  | { kind: 'instrument'; id: string };

export enum WeaponCategory {
  ALL = 'ALL',
  HARMONIC_HYBRID = 'HARMONIC_HYBRID',
  BLADE_BOW = 'BLADE_BOW',
  ENERGY_LASER = 'ENERGY_LASER',
  EMP_BLAST = 'EMP_BLAST',
  CYBER_MECH = 'CYBER_MECH',
}

export interface InstrumentLayer {
  id: string;
  name: string;
  model: InstrumentModel;
  enabled: boolean;
  volume: number;         // 0 - 1
  octave: number;         // -2 to +2
  semitoneOffset: number; // -12 to +12 (5도, 옥타브 등 레이어별 음정 쌓기)
  attack: number;         // 0.002 - 0.45 sec
  decay: number;          // 0.08 - 2.8 sec
  timbre: number;         // 0.05 - 1.0 배음 밝기 / 보잉 압력
  delaySec: number;       // 0 - 0.4 sec 발음 시간차 스태거링
}

export interface SoundBlockTemplate {
  id: string;
  name: string;
  roleTag: string;
  description: string;
  group: 'weapon' | 'instrument' | 'custom';
  kind: 'transient' | 'core' | 'noise' | 'instrument';
  accent: 'rose' | 'cyan' | 'amber' | 'violet' | 'emerald';
  transientPatch?: {
    transientType: TransientMode;
    transientPitch: number;
    transientReso: number;
    duration: number;
  };
  corePatch?: {
    waveform: OscillatorShape;
    startFreq: number;
    endFreq: number;
    pitchCurve: PitchCurveType;
    fmRatio: number;
    fmDepth: number;
    subMix: number;
    duration: number;
    drive: number;
  };
  noisePatch?: {
    noiseType: NoiseColor;
    filterType: FilterShape;
    filterCurve: FilterCurveType;
    filterStart: number;
    filterEnd: number;
    filterQ: number;
    noiseAttack: number;
    noiseDecay: number;
  };
  instrumentConfig?: Omit<InstrumentLayer, 'id' | 'enabled'>;
}

export interface SavedInstrumentPreset {
  id: string;
  name: string;
  categoryLabel: string;
  description: string;
  isCustom?: boolean;
  config: Omit<InstrumentLayer, 'id' | 'enabled'>;
}

export interface SavedSfxPreset {
  id: string;
  savedAt: string;
  savedAtIso?: string;
  tags?: string[];
  patch: SynthPatch;
}

export interface SynthPatch {
  name: string;
  category: WeaponCategory;
  description: string;

  // Per-Module Enable Switches for Clean Layer Stacking
  transientEnabled: boolean;
  coreEnabled: boolean;
  noiseEnabled: boolean;

  // Fix: Optional independent timing offsets for 2D Drag & Drop canvas placement
  transientDelay?: number;   // 0 - 0.35 sec
  noiseDelay?: number;       // 0 - 0.35 sec

  // Master Envelope & Timing
  duration: number;          // 0.08 - 3.2 sec
  attack: number;            // 0.001 - 0.8 sec
  punch: number;             // 0 - 1 sustain/punch body
  coreDelay: number;         // 0 - 0.35 sec pre-delay after transient

  // Weapon Module A: Physical Transient (Bow Twang / Katana Steel / Spark)
  transientType: TransientMode;
  transientMix: number;      // 0 - 1
  transientPitch: number;    // 60 - 2400 Hz
  transientReso: number;     // 0 - 1

  // Weapon Module B: Tonal & FM Energy Core
  tonalMix: number;          // 0 - 1
  waveform: OscillatorShape;
  startFreq: number;         // 30 - 4000 Hz
  endFreq: number;           // 20 - 4000 Hz
  pitchCurve: PitchCurveType;
  fmRatio: number;           // 0.25 - 12
  fmDepth: number;           // 0 - 2500 Hz
  subMix: number;            // 0 - 1 sub-octave impact

  // Weapon Module C: Kinetic Air / Whoosh / Blast Noise
  noiseMix: number;          // 0 - 1
  noiseType: NoiseColor;
  filterType: FilterShape;
  filterCurve: FilterCurveType;
  filterStart: number;       // 60 - 12000 Hz
  filterEnd: number;         // 60 - 12000 Hz
  filterQ: number;           // 0.5 - 24
  noiseAttack: number;       // 0.001 - 0.8 sec
  noiseDecay: number;        // 0.04 - 3.0 sec

  // Multi-Instrument Stack (Up to 5 Simultaneous Layered Instruments)
  instrumentLayers: InstrumentLayer[];

  // Harmony & Cyber Arpeggiator Engine
  chordType: ChordVoicing;
  arpMode: ArpPattern;
  arpRateHz: number;         // 4 - 48 Hz note speed
  arpSteps: number;          // 1 - 12 notes
  harmonicSpread: number;    // 0 - 1 stereo/detune chorus richness

  // Perceptual Frequency Sculptor (EQ in dB)
  subWeightDb: number;       // -12 to +12 dB
  midBiteDb: number;         // -12 to +12 dB
  airShimmerDb: number;      // -12 to +12 dB

  // Master Cyber-FX & Modulation
  lfoRate: number;           // 0.5 - 65 Hz
  lfoDepth: number;          // 0 - 1
  drive: number;             // 0 - 1 wavefolder distortion
  crush: number;             // 0 - 1 cyber grit/quantize
  combDelayMs: number;       // 2 - 65 ms metallic resonator / room
  reverbMix: number;         // 0 - 0.85
}

export interface FrequencyZoneInfo {
  id: string;
  rangeLabel: string;
  minHz: number;
  maxHz: number;
  title: string;
  feeling: string;
  weaponExamples: string;
  badgeColor: string;
}
