import { GoogleGenAI, Type } from '@google/genai';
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
  SynthPatch,
  TransientMode,
  WeaponCategory,
} from '../types';

const clamp = (val: unknown, min: number, max: number, fallback: number): number => {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, num));
};

const pickEnum = <T extends string,>(val: unknown, allowed: readonly T[], fallback: T): T => {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val)
    ? (val as T)
    : fallback;
};

const ALLOWED_MODELS: readonly InstrumentModel[] = [
  'cyber_cello',
  'koto_harp',
  'brass_horn',
  'crystal_bell',
  'choir_pad',
  'sub_taiko',
  'pipe_organ',
  'neon_pluck',
];

// Fix: Add exponential backoff retry logic and transient 429/5xx detection to avoid overwhelming backend
const delayMs = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const isRetryableError = (err: unknown): boolean => {
  if (!err || typeof err !== 'object') return false;
  const status =
    (err as { status?: number; code?: number }).status ??
    (err as { code?: number }).code;
  if (typeof status === 'number') {
    return status === 429 || (status >= 500 && status < 600);
  }
  const msg = String((err as { message?: string }).message || '').toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('exhausted') ||
    msg.includes('quota') ||
    msg.includes('network') ||
    msg.includes('fetch')
  );
};

async function withExponentialBackoff<T,>(
  operation: () => Promise<T>,
  maxRetries = 3,
  initialDelayMs = 800
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= maxRetries || !isRetryableError(error)) {
        throw error;
      }
      const jitter = Math.random() * 250;
      const waitMs = initialDelayMs * Math.pow(2, attempt) + jitter;
      attempt += 1;
      await delayMs(waitMs);
    }
  }
}

export async function generateCyberPatchWithAI(prompt: string): Promise<SynthPatch> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY, vertexai: true });

  const systemInstruction = `당신은 AAA 사이버펑크 SF 게임의 수석 모듈러 사운드 디자이너입니다.
사용자의 요청을 분석하여 단일 음 집중 사운드 또는 다중 블록 합성 패치(물리 타격 Transient / 에너지 코어 Core / 공기 노이즈 Noise / 악기 instrumentLayers)를 깔끔하게 설계하세요.

핵심 레이어 전략:
1. 사용자가 "단일음", "소리 하나", "깔끔하게"를 원하면 가장 어울리는 모듈 1개만 켜고 나머지는 false/빈 배열로 두세요.
2. 복합 무기를 원하면 필요한 모듈만 켜고 각 악기 레이어의 시간차(delaySec: 0 ~ 0.12s)와 옥타브를 분리하세요.
3. 악기 모델(model): 'sub_taiko', 'koto_harp', 'cyber_cello', 'brass_horn', 'pipe_organ', 'crystal_bell', 'neon_pluck', 'choir_pad'.
이름과 설명은 한국어로 직관적이게 작성하세요.`;

  // Fix: Execute generateContent through exponential backoff wrapper
  const response = await withExponentialBackoff(() =>
    ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        role: 'user',
        parts: [{ text: `다음 효과음 패치를 설계해 주세요: "${prompt}"` }],
      },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            category: { type: Type.STRING },
            description: { type: Type.STRING },
            transientEnabled: { type: Type.BOOLEAN },
            coreEnabled: { type: Type.BOOLEAN },
            noiseEnabled: { type: Type.BOOLEAN },
            duration: { type: Type.NUMBER },
            attack: { type: Type.NUMBER },
            punch: { type: Type.NUMBER },
            coreDelay: { type: Type.NUMBER },
            transientType: { type: Type.STRING },
            transientMix: { type: Type.NUMBER },
            transientPitch: { type: Type.NUMBER },
            transientReso: { type: Type.NUMBER },
            tonalMix: { type: Type.NUMBER },
            waveform: { type: Type.STRING },
            startFreq: { type: Type.NUMBER },
            endFreq: { type: Type.NUMBER },
            pitchCurve: { type: Type.STRING },
            fmRatio: { type: Type.NUMBER },
            fmDepth: { type: Type.NUMBER },
            subMix: { type: Type.NUMBER },
            noiseMix: { type: Type.NUMBER },
            noiseType: { type: Type.STRING },
            filterType: { type: Type.STRING },
            filterCurve: { type: Type.STRING },
            filterStart: { type: Type.NUMBER },
            filterEnd: { type: Type.NUMBER },
            filterQ: { type: Type.NUMBER },
            noiseAttack: { type: Type.NUMBER },
            noiseDecay: { type: Type.NUMBER },
            instrumentLayers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  model: { type: Type.STRING },
                  volume: { type: Type.NUMBER },
                  octave: { type: Type.INTEGER },
                  semitoneOffset: { type: Type.INTEGER },
                  attack: { type: Type.NUMBER },
                  decay: { type: Type.NUMBER },
                  timbre: { type: Type.NUMBER },
                  delaySec: { type: Type.NUMBER },
                },
                required: [
                  'name',
                  'model',
                  'volume',
                  'octave',
                  'semitoneOffset',
                  'attack',
                  'decay',
                  'timbre',
                  'delaySec',
                ],
              },
            },
            chordType: { type: Type.STRING },
            arpMode: { type: Type.STRING },
            arpRateHz: { type: Type.NUMBER },
            arpSteps: { type: Type.INTEGER },
            harmonicSpread: { type: Type.NUMBER },
            subWeightDb: { type: Type.NUMBER },
            midBiteDb: { type: Type.NUMBER },
            airShimmerDb: { type: Type.NUMBER },
            lfoRate: { type: Type.NUMBER },
            lfoDepth: { type: Type.NUMBER },
            drive: { type: Type.NUMBER },
            crush: { type: Type.NUMBER },
            combDelayMs: { type: Type.NUMBER },
            reverbMix: { type: Type.NUMBER },
          },
          required: [
            'name',
            'category',
            'description',
            'transientEnabled',
            'coreEnabled',
            'noiseEnabled',
            'duration',
            'attack',
            'punch',
            'coreDelay',
            'transientType',
            'transientMix',
            'transientPitch',
            'transientReso',
            'tonalMix',
            'waveform',
            'startFreq',
            'endFreq',
            'pitchCurve',
            'fmRatio',
            'fmDepth',
            'subMix',
            'noiseMix',
            'noiseType',
            'filterType',
            'filterCurve',
            'filterStart',
            'filterEnd',
            'filterQ',
            'noiseAttack',
            'noiseDecay',
            'instrumentLayers',
            'chordType',
            'arpMode',
            'arpRateHz',
            'arpSteps',
            'harmonicSpread',
            'subWeightDb',
            'midBiteDb',
            'airShimmerDb',
            'lfoRate',
            'lfoDepth',
            'drive',
            'crush',
            'combDelayMs',
            'reverbMix',
          ],
        },
      },
    })
  );

  // Fix: Guard against empty or malformed JSON responses from the API
  const rawText = response?.text?.trim();
  if (!rawText) {
    throw new Error('EMPTY_AI_RESPONSE');
  }

  let parsed: Record<string, unknown>;
  try {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    const candidate = JSON.parse(cleaned);
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      throw new Error('INVALID_AI_JSON_ROOT');
    }
    parsed = candidate as Record<string, unknown>;
  } catch {
    throw new Error('MALFORMED_AI_JSON');
  }

  const rawLayers = Array.isArray(parsed.instrumentLayers) ? parsed.instrumentLayers.slice(0, 4) : [];
  const parsedLayers: InstrumentLayer[] = rawLayers
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item: Record<string, unknown>, idx: number) => ({
      id: `ai-layer-${Date.now()}-${idx}`,
      name:
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim()
          : `AI 악기 레이어 ${idx + 1}`,
      model: pickEnum<InstrumentModel>(item.model, ALLOWED_MODELS, 'cyber_cello'),
      enabled: true,
      volume: clamp(item.volume, 0.1, 1, 0.75),
      octave: Math.round(clamp(item.octave, -2, 2, 0)),
      semitoneOffset: Math.round(clamp(item.semitoneOffset, -12, 12, 0)),
      attack: clamp(item.attack, 0.002, 0.45, 0.015),
      decay: clamp(item.decay, 0.08, 2.8, 0.75),
      timbre: clamp(item.timbre, 0.05, 1, 0.75),
      delaySec: clamp(item.delaySec, 0, 0.4, idx * 0.025),
    }));

  return {
    name:
      typeof parsed.name === 'string' && parsed.name.trim()
        ? parsed.name.trim()
        : 'AI 하이브리드 사운드',
    category: pickEnum<WeaponCategory>(
      parsed.category,
      [
        WeaponCategory.HARMONIC_HYBRID,
        WeaponCategory.BLADE_BOW,
        WeaponCategory.ENERGY_LASER,
        WeaponCategory.EMP_BLAST,
        WeaponCategory.CYBER_MECH,
      ],
      WeaponCategory.HARMONIC_HYBRID
    ),
    description:
      typeof parsed.description === 'string' && parsed.description.trim()
        ? parsed.description.trim()
        : 'Gemini AI가 자동 설계한 커스텀 효과음',
    transientEnabled: typeof parsed.transientEnabled === 'boolean' ? parsed.transientEnabled : true,
    coreEnabled: typeof parsed.coreEnabled === 'boolean' ? parsed.coreEnabled : true,
    noiseEnabled: typeof parsed.noiseEnabled === 'boolean' ? parsed.noiseEnabled : true,
    duration: clamp(parsed.duration, 0.08, 3.2, 0.85),
    attack: clamp(parsed.attack, 0.001, 0.8, 0.01),
    punch: clamp(parsed.punch, 0, 1, 0.55),
    coreDelay: clamp(parsed.coreDelay, 0, 0.35, 0.01),
    transientType: pickEnum<TransientMode>(
      parsed.transientType,
      ['none', 'twang', 'metallic', 'zap', 'click'],
      'zap'
    ),
    transientMix: clamp(parsed.transientMix, 0, 1, 0.75),
    transientPitch: clamp(parsed.transientPitch, 60, 2400, 880),
    transientReso: clamp(parsed.transientReso, 0.1, 0.95, 0.8),
    tonalMix: clamp(parsed.tonalMix, 0, 1, 0.65),
    waveform: pickEnum<OscillatorShape>(
      parsed.waveform,
      ['sine', 'triangle', 'sawtooth', 'square'],
      'sawtooth'
    ),
    startFreq: clamp(parsed.startFreq, 30, 4000, 330),
    endFreq: clamp(parsed.endFreq, 20, 4000, 110),
    pitchCurve: pickEnum<PitchCurveType>(
      parsed.pitchCurve,
      ['exp', 'linear', 'rise-drop', 'bounce'],
      'exp'
    ),
    fmRatio: clamp(parsed.fmRatio, 0.25, 12, 2.0),
    fmDepth: clamp(parsed.fmDepth, 0, 2500, 420),
    subMix: clamp(parsed.subMix, 0, 1, 0.55),
    noiseMix: clamp(parsed.noiseMix, 0, 1, 0.58),
    noiseType: pickEnum<NoiseColor>(parsed.noiseType, ['white', 'pink', 'metallic'], 'white'),
    filterType: pickEnum<FilterShape>(
      parsed.filterType,
      ['bandpass', 'lowpass', 'highpass', 'notch'],
      'bandpass'
    ),
    filterCurve: pickEnum<FilterCurveType>(parsed.filterCurve, ['sweep', 'bell'], 'bell'),
    filterStart: clamp(parsed.filterStart, 60, 12000, 900),
    filterEnd: clamp(parsed.filterEnd, 60, 12000, 3800),
    filterQ: clamp(parsed.filterQ, 0.5, 24, 4.5),
    noiseAttack: clamp(parsed.noiseAttack, 0.001, 0.8, 0.02),
    noiseDecay: clamp(parsed.noiseDecay, 0.04, 3.0, 0.52),
    instrumentLayers: parsedLayers,
    chordType: pickEnum<ChordVoicing>(
      parsed.chordType,
      ['single', 'power5', 'cyberMin7', 'sus4Future', 'dimTension', 'maj9Crystal', 'octStack'],
      'power5'
    ),
    arpMode: pickEnum<ArpPattern>(
      parsed.arpMode,
      ['chord', 'up', 'down', 'updown', 'random'],
      'chord'
    ),
    arpRateHz: clamp(parsed.arpRateHz, 4, 48, 20),
    arpSteps: Math.round(clamp(parsed.arpSteps, 1, 12, 4)),
    harmonicSpread: clamp(parsed.harmonicSpread, 0, 1, 0.42),
    subWeightDb: clamp(parsed.subWeightDb, -12, 12, 3),
    midBiteDb: clamp(parsed.midBiteDb, -12, 12, 3),
    airShimmerDb: clamp(parsed.airShimmerDb, -12, 12, 4),
    lfoRate: clamp(parsed.lfoRate, 0.5, 65, 18),
    lfoDepth: clamp(parsed.lfoDepth, 0, 1, 0.16),
    drive: clamp(parsed.drive, 0, 1, 0.3),
    crush: clamp(parsed.crush, 0, 1, 0.08),
    combDelayMs: clamp(parsed.combDelayMs, 2, 65, 12),
    reverbMix: clamp(parsed.reverbMix, 0, 0.85, 0.38),
  };
}

export interface AiHealthStatus {
  ok: boolean;
  authOk: boolean;
  message: string;
}

/**
 * Probes the local proxy before spending time on an AI request.
 * Returns quickly (2.5s) so the UI can fall back to the offline generator.
 */
export async function checkAiHealth(timeoutMs = 2500): Promise<AiHealthStatus> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch('/api/health', { signal: controller.signal });
    if (!response.ok) {
      return { ok: false, authOk: false, message: `HTTP ${response.status}` };
    }
    const data = (await response.json()) as {
      ok?: boolean;
      auth?: { ok?: boolean; message?: string };
    };
    return {
      ok: Boolean(data?.ok),
      authOk: Boolean(data?.auth?.ok),
      message: typeof data?.auth?.message === 'string' ? data.auth.message : '',
    };
  } catch (error) {
    return {
      ok: false,
      authOk: false,
      message: error instanceof Error ? error.message : 'health-check-failed',
    };
  } finally {
    clearTimeout(timer);
  }
}
