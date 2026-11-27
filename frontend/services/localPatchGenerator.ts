import { PRESET_PATCHES } from '../constants';
import { clonePatch } from '../lib/patch';
import {
  InstrumentLayer,
  InstrumentModel,
  SynthPatch,
  WeaponCategory,
} from '../types';

export const LOCAL_PROMPT_SUGGESTIONS = [
  '가야금 + 중력 카타나',
  '궤도 EMP 폭발',
  '프리즘 레이저 캐논',
  '보스 등장 워혼',
  '마법 방어막',
  '기계 레일건 격발',
];

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const hashString = (input: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const createRandom = (seed: number) => {
  let state = seed || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

const hasAny = (text: string, keywords: string[]): boolean =>
  keywords.some((keyword) => text.includes(keyword));

const inferCategory = (text: string): WeaponCategory => {
  if (hasAny(text, ['폭발', 'emp', '포격', 'explosion', 'blast', '붕괴'])) {
    return WeaponCategory.EMP_BLAST;
  }
  if (hasAny(text, ['레이저', '빔', '광자', 'laser', 'beam'])) {
    return WeaponCategory.ENERGY_LASER;
  }
  if (
    hasAny(text, ['칼', '검', '참격', '블레이드', 'slash', '카타나', 'blade', '활', 'bow', '화살', 'arrow'])
  ) {
    return WeaponCategory.BLADE_BOW;
  }
  if (hasAny(text, ['로봇', '기계', '메카', '레일건', 'mech', 'robot', 'railgun', '서보'])) {
    return WeaponCategory.CYBER_MECH;
  }
  return WeaponCategory.HARMONIC_HYBRID;
};

export function generateLocalPatch(prompt: string): SynthPatch {
  const cleanedPrompt = prompt.trim();
  const text = cleanedPrompt.toLowerCase();
  const seed = hashString(text || 'cybersfx');
  const random = createRandom(seed);
  const patch = clonePatch(PRESET_PATCHES[4]);

  patch.name = cleanedPrompt.slice(0, 36) || '로컬 사이버 사운드';
  patch.description = `"${cleanedPrompt || '사이버 효과음'}" 키워드로 오프라인 생성한 패치`;
  patch.category = inferCategory(text);
  patch.instrumentLayers = [];
  patch.transientEnabled = false;
  patch.coreEnabled = false;
  patch.noiseEnabled = false;
  patch.transientType = 'none';
  patch.arpMode = 'chord';
  patch.chordType = 'power5';
  patch.arpRateHz = 18;
  patch.arpSteps = 3;
  patch.duration = 1.0;
  patch.reverbMix = 0.38;
  patch.drive = 0.2;
  patch.crush = 0.04;
  patch.combDelayMs = 11;
  patch.lfoDepth = 0.08;
  patch.lfoRate = 12;
  patch.subWeightDb = 2;
  patch.midBiteDb = 3;
  patch.airShimmerDb = 4;

  const addLayer = (
    model: InstrumentModel,
    name: string,
    overrides: Partial<Omit<InstrumentLayer, 'id' | 'enabled' | 'model' | 'name'>> = {}
  ) => {
    if (patch.instrumentLayers.length >= 5) return;
    if (patch.instrumentLayers.some((layer) => layer.model === model)) return;
    patch.instrumentLayers.push({
      id: `local-${model}-${patch.instrumentLayers.length}-${seed.toString(36)}`,
      name,
      model,
      enabled: true,
      volume: 0.8,
      octave: 0,
      semitoneOffset: 0,
      attack: 0.01,
      decay: 0.8,
      timbre: 0.78,
      delaySec: 0,
      ...overrides,
    });
  };

  const isExplosion = hasAny(text, ['폭발', 'emp', '포격', 'explosion', 'blast', '붕괴']);
  const isLaser = hasAny(text, ['레이저', '빔', '광자', 'laser', 'beam']);
  const isBlade = hasAny(text, ['칼', '검', '참격', '블레이드', 'slash', '카타나', 'blade']);
  const isMagic = hasAny(text, ['마법', '주문', '신성', '치유', '방어막', '실드', 'magic', 'shield']);
  const isMech = hasAny(text, ['로봇', '기계', '메카', '레일건', 'mech', 'robot', 'railgun', '서보']);
  const isHeavy = hasAny(text, ['보스', '중력', '거대', '묵직', '무거', '대검', '타이코']);
  const isDark = hasAny(text, ['어둡', '다크', '공포', '저주', '그림자', 'dark', 'horror']);
  const isBright = hasAny(text, ['밝', '빛', '프리즘', '신비', '크리스탈', 'bright', 'crystal']);
  const isFast = hasAny(text, ['빠르', '속도', '연타', '아르페지오', 'arp', 'fast']);
  const isWind = hasAny(text, ['바람', '공기', '화살', 'whoosh', 'wind', 'arrow']);
  const isString = hasAny(text, ['가야금', 'koto', '하프', 'harp', '거문고', '현', 'string']);
  const isPercussion = hasAny(text, ['타이코', '북', 'drum', '타악', '임팩트', 'impact']);
  const isBell = hasAny(text, ['벨', '크리스탈', '차임', 'bell', '프리즘']);
  const isChoir = hasAny(text, ['성가', 'choir', '패드', 'pad']);
  const isOrgan = hasAny(text, ['오르간', 'organ', '고딕']);
  const isBrass = hasAny(text, ['워혼', 'brass', '금관', '호른', 'horn']);
  const isSynth = hasAny(text, ['네온', 'pluck', '플럭', '신스', 'synth', '사이버', 'cyber']);

  if (isString) addLayer('koto_harp', '가야금 탄현', { decay: 0.72, timbre: 0.82 });
  if (hasAny(text, ['첼로', 'cello', '현악'])) {
    addLayer('cyber_cello', '다크 첼로', {
      octave: -1,
      attack: 0.04,
      decay: 1.1,
      timbre: 0.76,
    });
  }
  if (isPercussion) {
    addLayer('sub_taiko', '타이코 임팩트', { octave: -1, decay: 0.62, timbre: 0.68 });
  }
  if (isBell || isBright) {
    addLayer('crystal_bell', '크리스탈 벨', {
      octave: 1,
      decay: 0.9,
      timbre: 0.87,
      delaySec: 0.03,
    });
  }
  if (isOrgan) addLayer('pipe_organ', '고딕 오르간', { decay: 1.2, timbre: 0.8 });
  if (isChoir || isMagic) {
    addLayer('choir_pad', '성가대 패드', { attack: 0.1, decay: 1.3, timbre: 0.74 });
  }
  if (isSynth || isLaser) {
    addLayer('neon_pluck', '네온 플럭', { decay: 0.48, timbre: 0.86 });
  }
  if (isBrass || isHeavy) {
    addLayer('brass_horn', '워혼 브라스', {
      octave: -1,
      attack: 0.04,
      decay: 1.4,
      timbre: 0.84,
      delaySec: 0.02,
    });
  }
  if (patch.instrumentLayers.length === 0) {
    if (isDark) {
      addLayer('cyber_cello', '다크 첼로', { octave: -1, decay: 1.1, timbre: 0.72 });
    } else if (isBright) {
      addLayer('crystal_bell', '크리스탈 벨', { octave: 1, decay: 0.9, timbre: 0.88 });
    } else {
      addLayer('neon_pluck', '네온 플럭', { decay: 0.5, timbre: 0.84 });
    }
  }

  if (isExplosion) {
    patch.transientEnabled = true;
    patch.transientType = 'zap';
    patch.transientMix = 0.9;
    patch.transientPitch = 1600;
    patch.transientReso = 0.82;
    patch.coreEnabled = true;
    patch.tonalMix = 0.68;
    patch.waveform = 'sawtooth';
    patch.startFreq = 180;
    patch.endFreq = 32;
    patch.pitchCurve = 'exp';
    patch.fmRatio = 1.6;
    patch.fmDepth = 900;
    patch.subMix = 0.92;
    patch.noiseEnabled = true;
    patch.noiseMix = 0.9;
    patch.noiseType = 'white';
    patch.filterType = 'lowpass';
    patch.filterCurve = 'sweep';
    patch.filterStart = 9000;
    patch.filterEnd = 130;
    patch.filterQ = 4.5;
    patch.noiseAttack = 0.006;
    patch.noiseDecay = 1.6;
    patch.duration = 2.0;
    patch.reverbMix = 0.55;
    patch.drive = 0.55;
    patch.crush = 0.24;
    patch.subWeightDb = 8;
    patch.midBiteDb = 2;
    patch.airShimmerDb = 1;
    patch.chordType = 'dimTension';
    patch.arpMode = 'down';
    patch.arpRateHz = 14;
    patch.arpSteps = 4;
  } else if (isLaser) {
    patch.transientEnabled = true;
    patch.transientType = 'zap';
    patch.transientMix = 0.82;
    patch.transientPitch = 2000;
    patch.transientReso = 0.7;
    patch.coreEnabled = true;
    patch.tonalMix = 0.74;
    patch.waveform = 'sawtooth';
    patch.startFreq = 1200;
    patch.endFreq = 220;
    patch.pitchCurve = 'exp';
    patch.fmRatio = 2.2;
    patch.fmDepth = 480;
    patch.subMix = 0.35;
    patch.noiseEnabled = true;
    patch.noiseMix = 0.42;
    patch.noiseType = 'white';
    patch.filterType = 'bandpass';
    patch.filterCurve = 'sweep';
    patch.filterStart = 8200;
    patch.filterEnd = 900;
    patch.filterQ = 5.5;
    patch.noiseAttack = 0.004;
    patch.noiseDecay = 0.3;
    patch.duration = 0.8;
    patch.reverbMix = 0.45;
    patch.drive = 0.26;
    patch.crush = 0.06;
    patch.chordType = 'maj9Crystal';
    patch.arpMode = 'updown';
    patch.arpRateHz = 30;
    patch.arpSteps = 7;
    patch.airShimmerDb = 7;
    patch.midBiteDb = 4;
    patch.subWeightDb = 1;
  } else if (isBlade || isWind) {
    const isArrow = !isBlade && isWind;
    patch.transientEnabled = true;
    patch.transientType = isArrow ? 'twang' : 'metallic';
    patch.transientMix = 0.9;
    patch.transientPitch = isArrow ? 220 : 1400;
    patch.transientReso = 0.86;
    patch.noiseEnabled = true;
    patch.noiseMix = 0.78;
    patch.noiseType = 'white';
    patch.filterType = 'bandpass';
    patch.filterCurve = 'bell';
    patch.filterStart = 420;
    patch.filterEnd = 6200;
    patch.filterQ = 5.5;
    patch.noiseAttack = 0.018;
    patch.noiseDecay = 0.42;
    patch.duration = 0.82;
    patch.reverbMix = 0.35;
    patch.drive = 0.32;
    patch.chordType = isDark ? 'cyberMin7' : 'power5';
    patch.arpMode = 'up';
    patch.arpRateHz = 24;
    patch.arpSteps = 5;
    if (hasAny(text, ['에너지', '빔', '마법', '사이버', 'energy'])) {
      patch.coreEnabled = true;
      patch.tonalMix = 0.36;
      patch.waveform = 'triangle';
      patch.startFreq = 220;
      patch.endFreq = 110;
      patch.pitchCurve = 'rise-drop';
      patch.fmRatio = 2.0;
      patch.fmDepth = 260;
      patch.subMix = 0.3;
    }
  } else if (isMagic) {
    patch.coreEnabled = true;
    patch.tonalMix = 0.62;
    patch.waveform = 'triangle';
    patch.startFreq = 440;
    patch.endFreq = 440;
    patch.pitchCurve = 'linear';
    patch.fmRatio = 2.0;
    patch.fmDepth = 260;
    patch.subMix = 0.25;
    patch.noiseEnabled = true;
    patch.noiseMix = 0.38;
    patch.noiseType = 'white';
    patch.filterType = 'highpass';
    patch.filterCurve = 'sweep';
    patch.filterStart = 2400;
    patch.filterEnd = 7200;
    patch.filterQ = 1.2;
    patch.noiseAttack = 0.12;
    patch.noiseDecay = 1.2;
    patch.duration = 1.6;
    patch.reverbMix = 0.62;
    patch.chordType = 'maj9Crystal';
    patch.arpMode = 'up';
    patch.arpRateHz = 16;
    patch.arpSteps = 6;
    patch.airShimmerDb = 7;
    patch.subWeightDb = 1;
    patch.midBiteDb = 3;
  } else if (isMech) {
    patch.transientEnabled = true;
    patch.transientType = 'click';
    patch.transientMix = 0.9;
    patch.transientPitch = 1150;
    patch.transientReso = 0.85;
    patch.coreEnabled = true;
    patch.tonalMix = 0.72;
    patch.waveform = 'square';
    patch.startFreq = 680;
    patch.endFreq = 40;
    patch.pitchCurve = 'exp';
    patch.fmRatio = 3.0;
    patch.fmDepth = 1200;
    patch.subMix = 0.85;
    patch.noiseEnabled = true;
    patch.noiseMix = 0.9;
    patch.noiseType = 'white';
    patch.filterType = 'lowpass';
    patch.filterCurve = 'sweep';
    patch.filterStart = 10500;
    patch.filterEnd = 260;
    patch.filterQ = 3.8;
    patch.noiseAttack = 0.003;
    patch.noiseDecay = 1.0;
    patch.duration = 1.25;
    patch.reverbMix = 0.46;
    patch.drive = 0.6;
    patch.crush = 0.2;
    patch.chordType = 'power5';
    patch.arpMode = 'chord';
    patch.arpRateHz = 20;
    patch.arpSteps = 3;
    patch.subWeightDb = 7;
    patch.midBiteDb = 4;
    patch.airShimmerDb = 2;
  } else {
    patch.transientEnabled = true;
    patch.transientType = isBright ? 'zap' : 'twang';
    patch.transientMix = 0.8;
    patch.transientPitch = isBright ? 1200 : 220;
    patch.transientReso = 0.8;
    patch.coreEnabled = true;
    patch.tonalMix = 0.6;
    patch.waveform = isDark ? 'sawtooth' : 'triangle';
    patch.startFreq = isDark ? 180 : 330;
    patch.endFreq = isDark ? 55 : 220;
    patch.pitchCurve = isDark ? 'exp' : 'bounce';
    patch.fmRatio = 2.0;
    patch.fmDepth = isDark ? 600 : 240;
    patch.subMix = 0.55;
    patch.noiseEnabled = true;
    patch.noiseMix = 0.55;
    patch.noiseType = isWind ? 'pink' : 'white';
    patch.filterType = isDark ? 'lowpass' : 'bandpass';
    patch.filterCurve = isWind ? 'sweep' : 'bell';
    patch.filterStart = isDark ? 3200 : 600;
    patch.filterEnd = isDark ? 220 : 4800;
    patch.filterQ = 4.2;
    patch.noiseAttack = 0.02;
    patch.noiseDecay = 0.6;
    patch.duration = 1.0;
    patch.reverbMix = 0.4;
    patch.drive = 0.28;
    patch.crush = 0.04;
    patch.chordType = isDark ? 'cyberMin7' : 'power5';
    patch.arpMode = isFast ? 'up' : 'chord';
    patch.arpRateHz = isFast ? 28 : 18;
    patch.arpSteps = isFast ? 6 : 3;
  }

  patch.startFreq = Math.round(
    clamp(patch.startFreq * (0.94 + random() * 0.12), 30, 4000)
  );
  patch.endFreq = Math.round(clamp(patch.endFreq * (0.94 + random() * 0.12), 20, 4000));
  patch.filterEnd = Math.round(
    clamp(patch.filterEnd * (0.9 + random() * 0.2), 60, 12000)
  );
  patch.transientPitch = Math.round(
    clamp(patch.transientPitch * (0.94 + random() * 0.12), 60, 2400)
  );
  patch.drive = Number(clamp(patch.drive * (0.9 + random() * 0.2), 0, 0.9).toFixed(2));

  return patch;
}
