import { CHORD_SEMITONES, PRESET_PATCHES } from '../constants';
import {
  InstrumentLayer,
  InstrumentModel,
  SoloTarget,
  SoundBlockTemplate,
  SynthPatch,
} from '../types';

const SAMPLE_RATE = 44100;

class CyberAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;

  public getContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ sampleRate: SAMPLE_RATE });
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.78;
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  private buildNoteSchedule(
    patch: SynthPatch,
    coreStart: number,
    dur: number
  ): { semitone: number; timeOffset: number; gateDur: number; panDetuneCents: number }[] {
    const baseChord = CHORD_SEMITONES[patch.chordType] || [0];
    const spreadCents = patch.harmonicSpread * 22;

    if (patch.arpMode === 'chord' || patch.arpSteps <= 1) {
      return baseChord.map((semi, idx) => {
        const centeredIdx = idx - (baseChord.length - 1) / 2;
        return {
          semitone: semi,
          timeOffset: coreStart,
          gateDur: dur,
          panDetuneCents: centeredIdx * spreadCents,
        };
      });
    }

    const steps = Math.max(2, Math.min(12, Math.round(patch.arpSteps)));
    const stepInterval = 1 / Math.max(4, Math.min(48, patch.arpRateHz));
    const pool: number[] =
      baseChord.length === 1
        ? [0, 7, 12]
        : [...baseChord, ...baseChord.map((s) => s + 12)];

    const notes: {
      semitone: number;
      timeOffset: number;
      gateDur: number;
      panDetuneCents: number;
    }[] = [];

    for (let i = 0; i < steps; i++) {
      let semi = 0;
      if (patch.arpMode === 'up') {
        semi = pool[i % pool.length];
      } else if (patch.arpMode === 'down') {
        const revIdx = (pool.length - 1 - (i % pool.length) + pool.length) % pool.length;
        semi = pool[revIdx];
      } else if (patch.arpMode === 'updown') {
        const cycleLen = Math.max(2, pool.length * 2 - 2);
        const pos = i % cycleLen;
        semi = pos < pool.length ? pool[pos] : pool[cycleLen - pos];
      } else {
        const pseudo = Math.abs(Math.sin((i + 1) * 12.9898 + patch.startFreq * 0.01));
        semi = pool[Math.floor(pseudo * pool.length) % pool.length];
      }

      const tOff = coreStart + i * stepInterval;
      const stepDur = Math.max(0.06, Math.min(dur, stepInterval * 1.65));
      const detune = (i % 2 === 0 ? 1 : -1) * spreadCents * 0.65;
      notes.push({
        semitone: semi,
        timeOffset: tOff,
        gateDur: stepDur,
        panDetuneCents: detune,
      });
    }

    return notes;
  }

  private createInstrumentPeriodicWave(
    ctx: BaseAudioContext,
    instrument: InstrumentModel,
    brightness: number
  ): PeriodicWave {
    const partials = 17;
    const real = new Float32Array(partials);
    const imag = new Float32Array(partials);
    const bright = 0.35 + brightness * 0.95;

    for (let n = 1; n < partials; n++) {
      if (instrument === 'cyber_cello') {
        imag[n] = (1 / Math.pow(n, 1.15 / bright)) * (n === 2 || n === 3 ? 1.35 : 1.0);
      } else if (instrument === 'brass_horn') {
        const formant = Math.exp(-Math.pow((n - 3.2) / (2.2 + brightness * 2.5), 2));
        imag[n] = 0.45 / n + formant * 0.85;
      } else if (instrument === 'koto_harp') {
        imag[n] = (1 / Math.pow(n, 0.95)) * (n % 4 === 0 ? 0.2 : 1.0) * bright;
      } else if (instrument === 'choir_pad') {
        const v1 = Math.exp(-Math.pow((n - 2) / 1.4, 2));
        const v2 = Math.exp(-Math.pow((n - 6) / 1.8, 2)) * brightness;
        imag[n] = v1 * 0.9 + v2 * 0.55 + 0.15 / n;
      } else if (instrument === 'pipe_organ') {
        const drawbar =
          n === 1
            ? 1.0
            : n === 2
              ? 0.85
              : n === 3
                ? 0.6
                : n === 4
                  ? 0.75
                  : n === 6
                    ? 0.45 * bright
                    : n === 8
                      ? 0.65 * bright
                      : n === 12 || n === 16
                        ? 0.35 * bright
                        : 0.04;
        imag[n] = drawbar;
      } else {
        imag[n] = 1 / n;
      }
    }

    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  }

  public scheduleSingleInstrumentLayerVoice(
    ctx: BaseAudioContext,
    dest: AudioNode,
    layer: InstrumentLayer,
    rootFreq: number,
    noteStart: number,
    voiceGainScale: number,
    harmonicSpread = 0.35
  ): void {
    if (!layer.enabled || layer.volume <= 0.01) return;

    const pitchShift = Math.pow(
      2,
      Math.max(-2, Math.min(2, layer.octave)) +
        Math.max(-12, Math.min(12, layer.semitoneOffset)) / 12
    );
    const baseFreq = Math.max(24, Math.min(7800, rootFreq * pitchShift));
    const tStart = noteStart + Math.max(0, Math.min(0.5, layer.delaySec));
    const iAttack = Math.max(0.002, Math.min(0.5, layer.attack));
    const iDecay = Math.max(0.08, Math.min(3.0, layer.decay));
    const mixAmp = layer.volume * voiceGainScale;
    const inst = layer.model;

    if (inst === 'sub_taiko') {
      const membrane = ctx.createOscillator();
      membrane.type = 'sine';
      membrane.frequency.setValueAtTime(Math.min(420, baseFreq * 2.1), tStart);
      membrane.frequency.exponentialRampToValueAtTime(Math.max(32, baseFreq * 0.55), tStart + 0.09);
      membrane.frequency.exponentialRampToValueAtTime(
        Math.max(26, baseFreq * 0.45),
        tStart + iDecay
      );

      const barrelOsc = ctx.createOscillator();
      barrelOsc.type = 'triangle';
      barrelOsc.frequency.setValueAtTime(Math.max(45, baseFreq * 0.82), tStart);
      barrelOsc.frequency.exponentialRampToValueAtTime(
        Math.max(36, baseFreq * 0.68),
        tStart + iDecay * 0.7
      );

      const skinSlap = ctx.createBufferSource();
      skinSlap.buffer = this.createNoiseBuffer(ctx, 0.045, 'pink');
      const slapFilter = ctx.createBiquadFilter();
      slapFilter.type = 'bandpass';
      slapFilter.frequency.setValueAtTime(480 + layer.timbre * 1400, tStart);
      slapFilter.Q.setValueAtTime(2.2, tStart);

      const slapGain = ctx.createGain();
      slapGain.gain.setValueAtTime(mixAmp * 0.75, tStart);
      slapGain.gain.exponentialRampToValueAtTime(0.0001, tStart + 0.042);

      const drumEnv = ctx.createGain();
      drumEnv.gain.setValueAtTime(0.0001, tStart);
      drumEnv.gain.linearRampToValueAtTime(mixAmp * 0.95, tStart + Math.min(0.015, iAttack));
      drumEnv.gain.exponentialRampToValueAtTime(0.0001, tStart + iDecay);

      membrane.connect(drumEnv);
      barrelOsc.connect(drumEnv);
      drumEnv.connect(dest);

      skinSlap.connect(slapFilter);
      slapFilter.connect(slapGain);
      slapGain.connect(dest);

      membrane.start(tStart);
      membrane.stop(tStart + iDecay + 0.03);
      barrelOsc.start(tStart);
      barrelOsc.stop(tStart + iDecay + 0.03);
      skinSlap.start(tStart);
      skinSlap.stop(tStart + 0.05);
      return;
    }

    if (inst === 'crystal_bell') {
      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(baseFreq, tStart);

      const modulator = ctx.createOscillator();
      modulator.type = 'sine';
      modulator.frequency.setValueAtTime(baseFreq * (2.0 + layer.timbre * 1.51), tStart);

      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(baseFreq * (0.8 + layer.timbre * 2.4), tStart);
      modGain.gain.exponentialRampToValueAtTime(1, tStart + iDecay * 0.65);

      const bellEnv = ctx.createGain();
      bellEnv.gain.setValueAtTime(0.0001, tStart);
      bellEnv.gain.linearRampToValueAtTime(mixAmp * 0.65, tStart + Math.min(0.02, iAttack));
      bellEnv.gain.exponentialRampToValueAtTime(0.0001, tStart + iDecay);

      modulator.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(bellEnv);
      bellEnv.connect(dest);

      modulator.start(tStart);
      modulator.stop(tStart + iDecay + 0.03);
      carrier.start(tStart);
      carrier.stop(tStart + iDecay + 0.03);
      return;
    }

    if (inst === 'neon_pluck') {
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscB.type = 'square';
      oscA.frequency.setValueAtTime(baseFreq, tStart);
      oscB.frequency.setValueAtTime(baseFreq * 1.006, tStart);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      const peakCut = Math.min(13000, baseFreq * (3 + layer.timbre * 10));
      lp.frequency.setValueAtTime(peakCut, tStart);
      lp.frequency.exponentialRampToValueAtTime(Math.max(180, baseFreq * 1.3), tStart + iDecay * 0.75);
      lp.Q.setValueAtTime(3.4, tStart);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, tStart);
      env.gain.linearRampToValueAtTime(mixAmp * 0.58, tStart + Math.min(0.015, iAttack));
      env.gain.exponentialRampToValueAtTime(0.0001, tStart + iDecay);

      oscA.connect(lp);
      oscB.connect(lp);
      lp.connect(env);
      env.connect(dest);

      oscA.start(tStart);
      oscA.stop(tStart + iDecay + 0.03);
      oscB.start(tStart);
      oscB.stop(tStart + iDecay + 0.03);
      return;
    }

    if (inst === 'koto_harp') {
      const wave = this.createInstrumentPeriodicWave(ctx, 'koto_harp', layer.timbre);
      const strOsc = ctx.createOscillator();
      strOsc.setPeriodicWave(wave);
      strOsc.frequency.setValueAtTime(baseFreq * 1.035, tStart);
      strOsc.frequency.exponentialRampToValueAtTime(baseFreq, tStart + 0.032);

      const bodyFilter = ctx.createBiquadFilter();
      bodyFilter.type = 'lowpass';
      bodyFilter.frequency.setValueAtTime(
        Math.min(12000, baseFreq * (3.5 + layer.timbre * 7)),
        tStart
      );
      bodyFilter.frequency.exponentialRampToValueAtTime(
        Math.max(240, baseFreq * 1.8),
        tStart + iDecay
      );
      bodyFilter.Q.setValueAtTime(2.6, tStart);

      const strEnv = ctx.createGain();
      strEnv.gain.setValueAtTime(0.0001, tStart);
      strEnv.gain.linearRampToValueAtTime(mixAmp * 0.74, tStart + Math.min(0.02, iAttack));
      strEnv.gain.exponentialRampToValueAtTime(0.0001, tStart + iDecay);

      strOsc.connect(bodyFilter);
      bodyFilter.connect(strEnv);
      strEnv.connect(dest);

      strOsc.start(tStart);
      strOsc.stop(tStart + iDecay + 0.03);
      return;
    }

    const wave = this.createInstrumentPeriodicWave(ctx, inst, layer.timbre);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.setPeriodicWave(wave);
    osc2.setPeriodicWave(wave);

    osc1.frequency.setValueAtTime(baseFreq, tStart);
    osc2.frequency.setValueAtTime(baseFreq * (1 + 0.0045 * (0.4 + harmonicSpread)), tStart);

    const vib = ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(inst === 'choir_pad' ? 5.2 : 6.0, tStart);
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(inst === 'pipe_organ' ? baseFreq * 0.003 : baseFreq * 0.007, tStart);
    vib.connect(vibGain);
    vibGain.connect(osc1.frequency);

    const formantFilter = ctx.createBiquadFilter();
    formantFilter.type = inst === 'choir_pad' ? 'bandpass' : 'lowpass';
    const cutoffPeak =
      inst === 'brass_horn'
        ? 900 + layer.timbre * 3600
        : inst === 'choir_pad'
          ? 850 + layer.timbre * 1800
          : inst === 'pipe_organ'
            ? 1800 + layer.timbre * 5200
            : 1100 + layer.timbre * 4200;

    formantFilter.frequency.setValueAtTime(cutoffPeak * 0.5, tStart);
    formantFilter.frequency.exponentialRampToValueAtTime(
      cutoffPeak,
      tStart + Math.max(0.02, iAttack)
    );
    formantFilter.frequency.exponentialRampToValueAtTime(
      Math.max(240, cutoffPeak * 0.6),
      tStart + iDecay
    );
    formantFilter.Q.setValueAtTime(inst === 'choir_pad' ? 3.0 : 1.6, tStart);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, tStart);
    env.gain.linearRampToValueAtTime(mixAmp * 0.58, tStart + iAttack);
    env.gain.exponentialRampToValueAtTime(0.0001, tStart + iDecay);

    osc1.connect(formantFilter);
    osc2.connect(formantFilter);
    formantFilter.connect(env);
    env.connect(dest);

    vib.start(tStart);
    vib.stop(tStart + iDecay + 0.03);
    osc1.start(tStart);
    osc1.stop(tStart + iDecay + 0.03);
    osc2.start(tStart);
    osc2.stop(tStart + iDecay + 0.03);
  }

  private scheduleGraph(
    ctx: BaseAudioContext,
    destination: AudioNode,
    patch: SynthPatch,
    startTime: number,
    variationCents = 0,
    solo: SoloTarget = null
  ): void {
    const detuneFactor = Math.pow(2, variationCents / 1200);
    const dur = Math.max(0.06, Math.min(3.5, patch.duration));
    const coreStart = startTime + (solo ? 0 : Math.max(0, Math.min(0.4, patch.coreDelay)));
    // Fix: Respect independent 2D stage drag offsets for transient and noise blocks
    const transientStart =
      startTime + (solo ? 0 : Math.max(0, Math.min(0.4, patch.transientDelay ?? 0)));
    const noiseStart =
      startTime + (solo ? 0 : Math.max(0, Math.min(0.4, patch.noiseDelay ?? patch.coreDelay)));

    const playTransient =
      solo !== null
        ? solo.kind === 'transient'
        : patch.transientEnabled && patch.transientType !== 'none' && patch.transientMix > 0.01;

    const playCore =
      solo !== null ? solo.kind === 'core' : patch.coreEnabled && patch.tonalMix > 0.01;

    const playNoise =
      solo !== null ? solo.kind === 'noise' : patch.noiseEnabled && patch.noiseMix > 0.01;

    const activeInstrumentLayers = patch.instrumentLayers.filter((l) => {
      if (solo !== null) {
        return solo.kind === 'instrument' && solo.id === l.id;
      }
      return l.enabled && l.volume > 0.01;
    });

    const noteEvents = this.buildNoteSchedule(patch, coreStart, dur);
    const maxInstTail = activeInstrumentLayers.reduce(
      (acc, l) => Math.max(acc, l.delaySec + l.decay),
      0
    );
    const lastNoteEnd = noteEvents.reduce(
      (maxEnd, ev) => Math.max(maxEnd, ev.timeOffset + Math.max(ev.gateDur, maxInstTail)),
      Math.max(coreStart, noiseStart, transientStart) + dur
    );
    const totalEnd = lastNoteEnd + 0.55;

    const preBus = ctx.createGain();
    preBus.gain.setValueAtTime(1.0, startTime);

    if (patch.lfoDepth > 0.01 && solo === null) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(Math.max(0.5, patch.lfoRate), startTime);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(patch.lfoDepth * 0.48, startTime);
      preBus.gain.setValueAtTime(1.0 - patch.lfoDepth * 0.42, startTime);
      lfo.connect(lfoGain);
      lfoGain.connect(preBus.gain);
      lfo.start(startTime);
      lfo.stop(totalEnd);
    }

    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.setValueAtTime(110, startTime);
    eqLow.gain.setValueAtTime(patch.subWeightDb || 0, startTime);

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.setValueAtTime(1850, startTime);
    eqMid.Q.setValueAtTime(1.25, startTime);
    eqMid.gain.setValueAtTime(patch.midBiteDb || 0, startTime);

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.setValueAtTime(5600, startTime);
    eqHigh.gain.setValueAtTime(patch.airShimmerDb || 0, startTime);

    const shaper = ctx.createWaveShaper();
    shaper.curve = this.createCyberDistortionCurve(patch.drive, patch.crush);
    shaper.oversample = '2x';

    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(1.0 - patch.reverbMix * 0.35, startTime);

    const wetGain = ctx.createGain();
    wetGain.gain.setValueAtTime(patch.reverbMix * 0.72, startTime);

    const combDelaySec = Math.max(0.002, Math.min(0.08, patch.combDelayMs / 1000));
    const comb1 = ctx.createDelay(0.15);
    comb1.delayTime.setValueAtTime(combDelaySec, startTime);
    const combFb1 = ctx.createGain();
    combFb1.gain.setValueAtTime(Math.min(0.74, 0.25 + patch.reverbMix * 0.55), startTime);

    const comb2 = ctx.createDelay(0.15);
    comb2.delayTime.setValueAtTime(Math.min(0.12, combDelaySec * 1.618), startTime);
    const combFb2 = ctx.createGain();
    combFb2.gain.setValueAtTime(Math.min(0.68, 0.2 + patch.reverbMix * 0.48), startTime);

    const dampFilter = ctx.createBiquadFilter();
    dampFilter.type = 'lowpass';
    dampFilter.frequency.setValueAtTime(5200, startTime);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-10, startTime);
    compressor.knee.setValueAtTime(8, startTime);
    compressor.ratio.setValueAtTime(6, startTime);
    compressor.attack.setValueAtTime(0.002, startTime);
    compressor.release.setValueAtTime(0.12, startTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.88, startTime);
    masterGain.gain.setValueAtTime(0.88, Math.max(startTime + 0.05, totalEnd - 0.06));
    masterGain.gain.linearRampToValueAtTime(0.0001, totalEnd);

    preBus.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(shaper);
    shaper.connect(dryGain);
    dryGain.connect(compressor);

    if (patch.reverbMix > 0.01) {
      shaper.connect(comb1);
      comb1.connect(dampFilter);
      dampFilter.connect(combFb1);
      combFb1.connect(comb1);
      dampFilter.connect(wetGain);

      shaper.connect(comb2);
      comb2.connect(combFb2);
      combFb2.connect(comb2);
      comb2.connect(wetGain);

      wetGain.connect(compressor);
    }

    compressor.connect(masterGain);
    masterGain.connect(destination);

    const simultaneousVoices = patch.arpMode === 'chord' ? noteEvents.length : 1.35;
    const layerCountNorm = 1 / Math.sqrt(Math.max(1, activeInstrumentLayers.length * 0.65));
    const voiceGainNorm = (1 / Math.sqrt(Math.max(1, simultaneousVoices))) * layerCountNorm;

    // Fix: When ONLY transient is enabled in single-sound mode, allow chords & arpeggios to play the transient melodically!
    const isPureSingleTransient =
      playTransient && !playCore && !playNoise && activeInstrumentLayers.length === 0;

    noteEvents.forEach((ev, idx) => {
      const semiRatio = Math.pow(2, (ev.semitone * 100 + ev.panDetuneCents) / 1200);
      const vStart = ev.timeOffset;
      const vDur = ev.gateDur;

      if (playCore) {
        const fStart = Math.max(20, Math.min(9500, patch.startFreq * detuneFactor * semiRatio));
        const fEnd = Math.max(18, Math.min(9500, patch.endFreq * detuneFactor * semiRatio));

        const carrier = ctx.createOscillator();
        carrier.type = patch.waveform;
        this.schedulePitchCurve(carrier.frequency, fStart, fEnd, patch.pitchCurve, vStart, vDur);

        if (patch.fmDepth > 1) {
          const modOsc = ctx.createOscillator();
          modOsc.type = 'sine';
          const modStart = Math.max(10, fStart * patch.fmRatio);
          const modEnd = Math.max(10, fEnd * patch.fmRatio);
          this.schedulePitchCurve(modOsc.frequency, modStart, modEnd, patch.pitchCurve, vStart, vDur);

          const modGain = ctx.createGain();
          modGain.gain.setValueAtTime(patch.fmDepth, vStart);
          modGain.gain.exponentialRampToValueAtTime(
            Math.max(1, patch.fmDepth * (0.15 + patch.punch * 0.5)),
            vStart + vDur
          );

          modOsc.connect(modGain);
          modGain.connect(carrier.frequency);
          modOsc.start(vStart);
          modOsc.stop(vStart + vDur + 0.04);
        }

        const tonalEnv = ctx.createGain();
        const atk = Math.min(vDur * 0.55, Math.max(0.0015, patch.attack));
        const holdPoint = Math.min(vDur * 0.85, atk + vDur * patch.punch * 0.35);
        const peakAmp =
          (solo?.kind === 'core' ? Math.max(0.55, patch.tonalMix) : patch.tonalMix) *
          0.72 *
          (1 / Math.sqrt(Math.max(1, simultaneousVoices)));

        tonalEnv.gain.setValueAtTime(0.0001, vStart);
        tonalEnv.gain.linearRampToValueAtTime(peakAmp, vStart + atk);
        tonalEnv.gain.setValueAtTime(peakAmp * (0.62 + patch.punch * 0.35), vStart + holdPoint);
        tonalEnv.gain.exponentialRampToValueAtTime(0.0001, vStart + vDur);

        carrier.connect(tonalEnv);
        tonalEnv.connect(preBus);
        carrier.start(vStart);
        carrier.stop(vStart + vDur + 0.04);

        if (idx === 0 && patch.subMix > 0.02) {
          const rootStart = Math.max(24, Math.min(260, patch.startFreq * detuneFactor * 0.5));
          const rootEnd = Math.max(20, Math.min(120, patch.endFreq * detuneFactor * 0.5));
          const subOsc = ctx.createOscillator();
          subOsc.type = 'sine';
          this.schedulePitchCurve(subOsc.frequency, rootStart, rootEnd, 'exp', coreStart, dur);

          const subEnv = ctx.createGain();
          subEnv.gain.setValueAtTime(0.0001, coreStart);
          subEnv.gain.linearRampToValueAtTime(
            patch.subMix * 0.78,
            coreStart + Math.min(0.015, Math.max(0.002, patch.attack))
          );
          subEnv.gain.exponentialRampToValueAtTime(0.0001, coreStart + dur);

          subOsc.connect(subEnv);
          subEnv.connect(preBus);
          subOsc.start(coreStart);
          subOsc.stop(coreStart + dur + 0.04);
        }
      }

      if (activeInstrumentLayers.length > 0) {
        const instRootFreq = patch.startFreq * detuneFactor * semiRatio;
        activeInstrumentLayers.forEach((instLayer) => {
          const effectiveLayer =
            solo?.kind === 'instrument'
              ? { ...instLayer, enabled: true, volume: Math.max(0.65, instLayer.volume) }
              : instLayer;
          this.scheduleSingleInstrumentLayerVoice(
            ctx,
            preBus,
            effectiveLayer,
            instRootFreq,
            vStart,
            voiceGainNorm,
            patch.harmonicSpread
          );
        });
      }

      if (isPureSingleTransient && patch.transientType !== 'none') {
        const tPitch = Math.max(55, Math.min(3500, patch.transientPitch * detuneFactor * semiRatio));
        this.scheduleTransientLayer(
          ctx,
          preBus,
          patch.transientType,
          patch.transientMix * voiceGainNorm,
          tPitch,
          patch.transientReso,
          vStart,
          vDur
        );
      }
    });

    if (playNoise) {
      const nDur = Math.max(0.04, Math.min(3.4, patch.noiseDecay + patch.noiseAttack));
      const noiseBuf = this.createNoiseBuffer(ctx, nDur + 0.1, patch.noiseType);
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;

      const filter1 = ctx.createBiquadFilter();
      filter1.type = patch.filterType;
      filter1.Q.setValueAtTime(Math.max(0.4, patch.filterQ), noiseStart);

      const filter2 = ctx.createBiquadFilter();
      filter2.type = patch.filterType;
      filter2.Q.setValueAtTime(Math.max(0.4, patch.filterQ * 0.6), noiseStart);

      const cStart = Math.max(50, Math.min(14000, patch.filterStart * detuneFactor));
      const cEnd = Math.max(50, Math.min(14000, patch.filterEnd * detuneFactor));

      if (patch.filterCurve === 'bell') {
        const peakTime = noiseStart + Math.max(0.015, Math.min(nDur * 0.42, patch.noiseAttack + 0.04));
        filter1.frequency.setValueAtTime(cStart, noiseStart);
        filter1.frequency.exponentialRampToValueAtTime(cEnd, peakTime);
        filter1.frequency.exponentialRampToValueAtTime(Math.max(60, cStart * 0.75), noiseStart + nDur);

        filter2.frequency.setValueAtTime(cStart, noiseStart);
        filter2.frequency.exponentialRampToValueAtTime(cEnd, peakTime);
        filter2.frequency.exponentialRampToValueAtTime(Math.max(60, cStart * 0.75), noiseStart + nDur);
      } else {
        filter1.frequency.setValueAtTime(cStart, noiseStart);
        filter1.frequency.exponentialRampToValueAtTime(cEnd, noiseStart + nDur);

        filter2.frequency.setValueAtTime(cStart, noiseStart);
        filter2.frequency.exponentialRampToValueAtTime(cEnd, noiseStart + nDur);
      }

      const noiseEnv = ctx.createGain();
      const nAtk = Math.min(nDur * 0.65, Math.max(0.002, patch.noiseAttack));
      const nMix = solo?.kind === 'noise' ? Math.max(0.65, patch.noiseMix) : patch.noiseMix;
      noiseEnv.gain.setValueAtTime(0.0001, noiseStart);
      noiseEnv.gain.linearRampToValueAtTime(nMix * 0.85, noiseStart + nAtk);
      noiseEnv.gain.exponentialRampToValueAtTime(0.0001, noiseStart + nDur);

      noiseSrc.connect(filter1);
      filter1.connect(filter2);
      filter2.connect(noiseEnv);
      noiseEnv.connect(preBus);

      noiseSrc.start(noiseStart);
      noiseSrc.stop(noiseStart + nDur + 0.03);
    }

    if (playTransient && !isPureSingleTransient && patch.transientType !== 'none') {
      const tPitch = Math.max(55, Math.min(3500, patch.transientPitch * detuneFactor));
      const tMix = solo?.kind === 'transient' ? Math.max(0.75, patch.transientMix) : patch.transientMix;
      this.scheduleTransientLayer(
        ctx,
        preBus,
        patch.transientType,
        tMix,
        tPitch,
        patch.transientReso,
        transientStart,
        dur
      );
    }
  }

  private schedulePitchCurve(
    param: AudioParam,
    startFreq: number,
    endFreq: number,
    curve: SynthPatch['pitchCurve'],
    t0: number,
    dur: number
  ): void {
    param.setValueAtTime(startFreq, t0);
    if (curve === 'exp') {
      param.exponentialRampToValueAtTime(Math.max(18, endFreq), t0 + dur);
    } else if (curve === 'linear') {
      param.linearRampToValueAtTime(Math.max(18, endFreq), t0 + dur);
    } else if (curve === 'rise-drop') {
      const peak = Math.min(9000, Math.max(startFreq, endFreq) * 1.75);
      param.exponentialRampToValueAtTime(peak, t0 + dur * 0.26);
      param.exponentialRampToValueAtTime(Math.max(18, endFreq), t0 + dur);
    } else if (curve === 'bounce') {
      param.exponentialRampToValueAtTime(Math.max(20, endFreq * 0.82), t0 + dur * 0.22);
      param.exponentialRampToValueAtTime(Math.max(24, endFreq * 1.18), t0 + dur * 0.46);
      param.exponentialRampToValueAtTime(Math.max(18, endFreq), t0 + dur);
    }
  }

  private scheduleTransientLayer(
    ctx: BaseAudioContext,
    dest: AudioNode,
    mode: SynthPatch['transientType'],
    mix: number,
    pitch: number,
    reso: number,
    t0: number,
    patchDur: number
  ): void {
    if (mode === 'twang') {
      const pluckDur = 0.014;
      const exciterBuf = this.createNoiseBuffer(ctx, pluckDur, 'pink');
      const exciter = ctx.createBufferSource();
      exciter.buffer = exciterBuf;

      const exciterGain = ctx.createGain();
      exciterGain.gain.setValueAtTime(mix * 1.1, t0);
      exciterGain.gain.exponentialRampToValueAtTime(0.001, t0 + pluckDur);

      const delaySec = Math.max(0.0031, Math.min(0.025, 1 / pitch));
      const stringDelay = ctx.createDelay(0.05);
      stringDelay.delayTime.setValueAtTime(delaySec, t0);
      stringDelay.delayTime.exponentialRampToValueAtTime(
        delaySec * 1.09,
        t0 + Math.min(0.45, patchDur)
      );

      const stringDamp = ctx.createBiquadFilter();
      stringDamp.type = 'lowpass';
      stringDamp.frequency.setValueAtTime(2200 + reso * 4500, t0);

      const fb = ctx.createGain();
      fb.gain.setValueAtTime(Math.min(0.92, 0.65 + reso * 0.27), t0);
      fb.gain.linearRampToValueAtTime(0.001, t0 + Math.min(0.85, patchDur + 0.2));

      const bodyOsc = ctx.createOscillator();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(pitch * 1.25, t0);
      bodyOsc.frequency.exponentialRampToValueAtTime(pitch * 0.92, t0 + 0.16);

      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(mix * 0.55, t0);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(0.48, patchDur + 0.1));

      exciter.connect(exciterGain);
      exciterGain.connect(dest);
      exciterGain.connect(stringDelay);
      stringDelay.connect(stringDamp);
      stringDamp.connect(fb);
      fb.connect(stringDelay);
      stringDamp.connect(dest);

      bodyOsc.connect(bodyGain);
      bodyGain.connect(dest);

      exciter.start(t0);
      exciter.stop(t0 + pluckDur + 0.005);
      bodyOsc.start(t0);
      bodyOsc.stop(t0 + Math.min(0.5, patchDur + 0.12));
    } else if (mode === 'metallic') {
      const ratios = [1.0, 1.47, 2.11, 2.93];
      const ringDur = Math.min(0.65, 0.12 + reso * 0.48);
      ratios.forEach((r, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(Math.min(11000, pitch * r), t0);
        osc.frequency.exponentialRampToValueAtTime(
          Math.min(11000, pitch * r * 0.97),
          t0 + ringDur
        );

        const g = ctx.createGain();
        const amp = (mix * 0.32) / (idx * 0.65 + 1);
        g.gain.setValueAtTime(amp, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + ringDur / (1 + idx * 0.3));

        osc.connect(g);
        g.connect(dest);
        osc.start(t0);
        osc.stop(t0 + ringDur + 0.02);
      });
    } else if (mode === 'zap') {
      const zapDur = 0.065;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(Math.min(9000, pitch * 2.4), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(80, pitch * 0.22), t0 + zapDur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(mix * 0.78, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + zapDur);

      osc.connect(g);
      g.connect(dest);
      osc.start(t0);
      osc.stop(t0 + zapDur + 0.01);
    } else if (mode === 'click') {
      const clickOsc = ctx.createOscillator();
      clickOsc.type = 'square';
      clickOsc.frequency.setValueAtTime(pitch, t0);
      clickOsc.frequency.exponentialRampToValueAtTime(Math.max(60, pitch * 0.28), t0 + 0.028);

      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(mix * 0.85, t0);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.03);

      const latchOsc = ctx.createOscillator();
      latchOsc.type = 'triangle';
      latchOsc.frequency.setValueAtTime(pitch * 1.6, t0 + 0.028);
      latchOsc.frequency.exponentialRampToValueAtTime(pitch * 0.6, t0 + 0.052);

      const latchGain = ctx.createGain();
      latchGain.gain.setValueAtTime(0.0001, t0);
      latchGain.gain.setValueAtTime(mix * 0.55, t0 + 0.028);
      latchGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);

      clickOsc.connect(clickGain);
      clickGain.connect(dest);
      latchOsc.connect(latchGain);
      latchGain.connect(dest);

      clickOsc.start(t0);
      clickOsc.stop(t0 + 0.035);
      latchOsc.start(t0);
      latchOsc.stop(t0 + 0.06);
    }
  }

  private createNoiseBuffer(
    ctx: BaseAudioContext,
    duration: number,
    type: SynthPatch['noiseType']
  ): AudioBuffer {
    const length = Math.max(256, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'white') {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    } else if (type === 'pink') {
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    } else {
      let hold = 0;
      let counter = 0;
      for (let i = 0; i < length; i++) {
        if (counter <= 0) {
          hold = (Math.random() * 2 - 1) * (Math.random() > 0.25 ? 1 : 0.15);
          counter = Math.floor(2 + Math.random() * 14);
        }
        counter--;
        data[i] = hold * Math.sin(i * 0.32);
      }
    }

    return buffer;
  }

  private createCyberDistortionCurve(drive: number, crush: number): Float32Array<ArrayBuffer> {
    const samples = 4096;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    const k = drive * 38;
    const steps = crush > 0.02 ? Math.max(4, Math.floor(64 * (1 - crush * 0.88))) : 0;

    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      let y = k > 0.1 ? (1 + k * 0.12) * Math.tanh(x * (1 + k * 0.25)) : x;
      if (drive > 0.55) {
        y = y + Math.sin(x * Math.PI * (1 + drive * 2.5)) * (drive - 0.55) * 0.35;
      }
      if (steps > 0) {
        y = Math.round(y * steps) / steps;
      }
      curve[i] = Math.max(-0.98, Math.min(0.98, y));
    }
    return curve;
  }

  public triggerLive(patch: SynthPatch, variationCents = 0, solo: SoloTarget = null): void {
    const ctx = this.getContext();
    const dest = this.analyser || ctx.destination;
    this.scheduleGraph(ctx, dest, patch, ctx.currentTime + 0.006, variationCents, solo);
  }

  // Fix: Support one-click preview of any SoundBlockTemplate inside SoundBlockPalette
  public triggerSoundBlockPreview(block: SoundBlockTemplate): void {
    if (block.kind === 'instrument' && block.instrumentConfig) {
      this.triggerStandaloneInstrument(block.instrumentConfig, 220);
      return;
    }

    const base: SynthPatch = {
      ...PRESET_PATCHES[0],
      transientEnabled: false,
      coreEnabled: false,
      noiseEnabled: false,
      instrumentLayers: [],
      chordType: 'single',
      arpMode: 'chord',
      reverbMix: 0.18,
    };

    if (block.kind === 'transient' && block.transientPatch) {
      base.transientEnabled = true;
      base.transientType = block.transientPatch.transientType;
      base.transientPitch = block.transientPatch.transientPitch;
      base.transientReso = block.transientPatch.transientReso;
      base.transientMix = 0.92;
      base.duration = block.transientPatch.duration;
    } else if (block.kind === 'core' && block.corePatch) {
      base.coreEnabled = true;
      base.tonalMix = 0.9;
      base.waveform = block.corePatch.waveform;
      base.startFreq = block.corePatch.startFreq;
      base.endFreq = block.corePatch.endFreq;
      base.pitchCurve = block.corePatch.pitchCurve;
      base.fmRatio = block.corePatch.fmRatio;
      base.fmDepth = block.corePatch.fmDepth;
      base.subMix = block.corePatch.subMix;
      base.duration = block.corePatch.duration;
      base.drive = block.corePatch.drive;
    } else if (block.kind === 'noise' && block.noisePatch) {
      base.noiseEnabled = true;
      base.noiseMix = 0.9;
      base.noiseType = block.noisePatch.noiseType;
      base.filterType = block.noisePatch.filterType;
      base.filterCurve = block.noisePatch.filterCurve;
      base.filterStart = block.noisePatch.filterStart;
      base.filterEnd = block.noisePatch.filterEnd;
      base.filterQ = block.noisePatch.filterQ;
      base.noiseAttack = block.noisePatch.noiseAttack;
      base.noiseDecay = block.noisePatch.noiseDecay;
      base.duration = Math.max(0.35, block.noisePatch.noiseAttack + block.noisePatch.noiseDecay);
    }

    this.triggerLive(base, 0, null);
  }

  public triggerStandaloneInstrument(
    config: Omit<InstrumentLayer, 'id' | 'enabled'>,
    rootFreq = 220
  ): void {
    const ctx = this.getContext();
    const dest = this.analyser || ctx.destination;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.85, ctx.currentTime);
    master.connect(dest);

    const tempLayer: InstrumentLayer = {
      ...config,
      id: 'preview',
      enabled: true,
      delaySec: 0,
      volume: Math.max(0.7, config.volume),
    };
    this.scheduleSingleInstrumentLayerVoice(
      ctx,
      master,
      tempLayer,
      rootFreq,
      ctx.currentTime + 0.006,
      1.0,
      0.35
    );
  }

  public triggerBurst(patch: SynthPatch, solo: SoloTarget = null): void {
    const ctx = this.getContext();
    const dest = this.analyser || ctx.destination;
    const spacing = Math.min(0.24, Math.max(0.11, patch.duration * 0.36));
    const offsets = [0, -85, 95];
    offsets.forEach((cents, idx) => {
      this.scheduleGraph(ctx, dest, patch, ctx.currentTime + 0.01 + idx * spacing, cents, solo);
    });
  }

  public async renderOfflineBuffer(patch: SynthPatch, solo: SoloTarget = null): Promise<AudioBuffer> {
    const arpExtra =
      patch.arpMode !== 'chord' && patch.arpSteps > 1
        ? patch.arpSteps / Math.max(4, patch.arpRateHz)
        : 0;
    const instTail = patch.instrumentLayers.reduce(
      (maxT, l) => (l.enabled ? Math.max(maxT, l.delaySec + l.decay * 0.85) : maxT),
      0
    );
    const maxDelay = Math.max(
      patch.coreDelay,
      patch.transientDelay ?? 0,
      patch.noiseDelay ?? 0
    );
    const renderSeconds = Math.max(
      0.22,
      Math.min(
        4.8,
        maxDelay +
          Math.max(patch.duration, instTail) +
          arpExtra +
          (patch.reverbMix > 0.05 ? 0.42 : 0.14)
      )
    );
    const length = Math.ceil(SAMPLE_RATE * renderSeconds);
    const offlineCtx = new OfflineAudioContext(1, length, SAMPLE_RATE);
    this.scheduleGraph(offlineCtx, offlineCtx.destination, patch, 0.005, 0, solo);
    return offlineCtx.startRendering();
  }

  public encodeWavBlob(audioBuffer: AudioBuffer): Blob {
    const samples = audioBuffer.getChannelData(0);
    const numSamples = samples.length;
    const bytesPerSample = 2;
    const dataSize = numSamples * bytesPerSample;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, audioBuffer.sampleRate, true);
    view.setUint32(28, audioBuffer.sampleRate * bytesPerSample, true);
    view.setUint16(32, bytesPerSample, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    let peak = 0.001;
    for (let i = 0; i < numSamples; i++) {
      const abs = Math.abs(samples[i]);
      if (abs > peak) peak = abs;
    }
    const normGain = peak > 0.02 ? Math.min(2.2, 0.91 / peak) : 1.0;

    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      const s = Math.max(-1, Math.min(1, samples[i] * normGain));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }
}

export const audioEngine = new CyberAudioEngine();
