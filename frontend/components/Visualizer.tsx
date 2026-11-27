import React, { useEffect, useRef, useState } from 'react';
import { FREQUENCY_ZONES } from '../constants';
import { SoloTarget, SynthPatch } from '../types';
import { audioEngine } from '../services/audioEngine';
import { KnobSlider } from './KnobSlider';

export type XYPadTarget = 'timbre' | 'harmony' | 'chrono';

interface ScopeHeaderProps {
  patch: SynthPatch;
  soloTarget: SoloTarget;
  onClearSolo: () => void;
  // Fix: Allow clicking frequency zone chips directly below the scope for instant tactile feedback
  onFocusFrequencyZone?: (minHz: number, maxHz: number, label: string) => void;
}

export const CompactScopeTelemetry: React.FC<ScopeHeaderProps> = ({
  patch,
  soloTarget,
  onClearSolo,
  onFocusFrequencyZone,
}) => {
  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderedPeaksRef = useRef<Float32Array | null>(null);
  const [viewMode, setViewMode] = useState<'spectrum_guide' | 'waveform'>('spectrum_guide');

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const buffer = await audioEngine.renderOfflineBuffer(patch, soloTarget);
        if (cancelled) return;
        const raw = buffer.getChannelData(0);
        const bins = 360;
        const block = Math.max(1, Math.floor(raw.length / bins));
        const peaks = new Float32Array(bins);
        for (let i = 0; i < bins; i++) {
          let maxAbs = 0;
          let signed = 0;
          const base = i * block;
          for (let j = 0; j < block && base + j < raw.length; j++) {
            const v = raw[base + j];
            if (Math.abs(v) > maxAbs) {
              maxAbs = Math.abs(v);
              signed = v;
            }
          }
          peaks[i] = signed;
        }
        renderedPeaksRef.current = peaks;
      } catch {
        // Ignore transient cancellation
      }
    }, 65);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [patch, soloTarget]);

  useEffect(() => {
    let rafId = 0;
    const timeData = new Uint8Array(1024);
    const freqData = new Uint8Array(1024);

    const hzToNormX = (hz: number) => {
      const minLog = Math.log10(20);
      const maxLog = Math.log10(16000);
      return Math.max(0, Math.min(1, (Math.log10(Math.max(20, hz)) - minLog) / (maxLog - minLog)));
    };

    const zoneColors = [
      'rgba(217, 70, 239, 0.10)',
      'rgba(244, 63, 94, 0.09)',
      'rgba(245, 158, 11, 0.09)',
      'rgba(16, 185, 129, 0.09)',
      'rgba(6, 182, 212, 0.10)',
      'rgba(56, 189, 248, 0.09)',
    ];

    const zoneHeaderLabels = [
      { min: 20, max: 80, text: '초저역 진동' },
      { min: 80, max: 250, text: '타격 무게감' },
      { min: 250, max: 800, text: '현·악기통 바디' },
      { min: 800, max: 2500, text: '금속 어택' },
      { min: 2500, max: 6000, text: '참격·스파크' },
      { min: 6000, max: 16000, text: '입자·공기감' },
    ];

    const draw = () => {
      const canvas = scopeCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#020617';
          ctx.fillRect(0, 0, w, h);

          const analyser = audioEngine.getAnalyser();
          let isLiveSignal = false;
          if (analyser) {
            analyser.getByteTimeDomainData(timeData);
            let energy = 0;
            for (let i = 0; i < timeData.length; i += 4) {
              energy += Math.abs(timeData[i] - 128);
            }
            isLiveSignal = energy > 160;
          }

          if (viewMode === 'spectrum_guide') {
            zoneHeaderLabels.forEach((z, idx) => {
              const x0 = hzToNormX(z.min) * w;
              const x1 = hzToNormX(z.max) * w;
              ctx.fillStyle = zoneColors[idx];
              ctx.fillRect(x0, 0, x1 - x0, h);

              ctx.strokeStyle = 'rgba(71, 85, 105, 0.4)';
              ctx.beginPath();
              ctx.moveTo(x0, 0);
              ctx.lineTo(x0, h);
              ctx.stroke();

              ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
              ctx.font = '11px monospace';
              ctx.fillText(z.text, x0 + 6, 15);
            });

            if (analyser) {
              analyser.getByteFrequencyData(freqData);
              const barCount = 96;
              const barW = w / barCount;
              const nyquist = 22050;

              for (let i = 0; i < barCount; i++) {
                const norm = i / barCount;
                const hz = 20 * Math.pow(16000 / 20, norm);
                const bin = Math.min(
                  freqData.length - 1,
                  Math.max(1, Math.round((hz / nyquist) * freqData.length))
                );
                const val = freqData[bin] / 255;
                const barH = Math.max(2, val * (h - 24));

                const grad = ctx.createLinearGradient(0, h, 0, h - barH);
                grad.addColorStop(0, 'rgba(6, 182, 212, 0.85)');
                grad.addColorStop(0.6, 'rgba(168, 85, 247, 0.9)');
                grad.addColorStop(1, 'rgba(251, 113, 133, 0.95)');
                ctx.fillStyle = grad;
                ctx.fillRect(i * barW + 1, h - barH, Math.max(2, barW - 2), barH);
              }
            }
          } else {
            ctx.strokeStyle = 'rgba(30, 41, 59, 0.65)';
            ctx.lineWidth = 1;
            for (let gx = 0; gx <= w; gx += w / 8) {
              ctx.beginPath();
              ctx.moveTo(gx, 0);
              ctx.lineTo(gx, h);
              ctx.stroke();
            }

            const peaks = renderedPeaksRef.current;
            if (peaks && peaks.length > 0) {
              ctx.beginPath();
              ctx.strokeStyle = isLiveSignal
                ? 'rgba(34, 211, 238, 0.28)'
                : 'rgba(34, 211, 238, 0.88)';
              ctx.lineWidth = isLiveSignal ? 1.25 : 1.75;
              for (let i = 0; i < peaks.length; i++) {
                const x = (i / (peaks.length - 1)) * w;
                const amp = Math.abs(peaks[i]);
                ctx.moveTo(x, h / 2 - amp * (h * 0.43));
                ctx.lineTo(x, h / 2 + amp * (h * 0.43));
              }
              ctx.stroke();
            }

            if (isLiveSignal && analyser) {
              ctx.beginPath();
              ctx.strokeStyle = '#f43f5e';
              ctx.shadowColor = '#f43f5e';
              ctx.shadowBlur = 10;
              ctx.lineWidth = 2.2;
              const slice = w / (timeData.length - 1);
              for (let i = 0; i < timeData.length; i++) {
                const v = (timeData[i] - 128) / 128;
                const y = h / 2 + v * (h * 0.44);
                if (i === 0) ctx.moveTo(0, y);
                else ctx.lineTo(i * slice, y);
              }
              ctx.stroke();
              ctx.shadowBlur = 0;
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [viewMode]);

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 shadow-xl h-full flex flex-col justify-between gap-2.5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            <span className="font-mono text-xs uppercase tracking-wider text-cyan-300 font-bold">
              주파수별 느낌 & 파형 모니터
            </span>
            {soloTarget && (
              <button
                type="button"
                onClick={onClearSolo}
                className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-400/50 text-[11px] font-bold animate-pulse"
              >
                SOLO 해제
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('spectrum_guide')}
              className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors ${
                viewMode === 'spectrum_guide'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              주파수 (FFT)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('waveform')}
              className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors ${
                viewMode === 'waveform'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              파형 (WAVE)
            </button>
          </div>
        </div>

        <canvas
          ref={scopeCanvasRef}
          width={920}
          height={145}
          className="w-full h-36 rounded-xl border border-slate-800/90 bg-slate-950"
        />
      </div>

      {/* Interactive Frequency Feel Quick Buttons */}
      {onFocusFrequencyZone && (
        <div>
          <div className="text-[11px] text-slate-400 mb-1.5">
            원하는 주파수 질감을 클릭하면 해당 대역이 강조됩니다:
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {FREQUENCY_ZONES.map((zone) => (
              <button
                key={zone.id}
                type="button"
                onClick={() => onFocusFrequencyZone(zone.minHz, zone.maxHz, zone.title)}
                title={zone.feeling}
                className="text-left px-2.5 py-1.5 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/40 transition-all"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-slate-100 truncate">
                    {zone.title}
                  </span>
                  <span className="text-[9px] font-mono text-cyan-400 flex-shrink-0">
                    {zone.rangeLabel.split(' ')[0]}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 truncate">{zone.feeling}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface SingleXYPadProps {
  title: string;
  subtitle: string;
  xAxisLabel: string;
  yAxisLabel: string;
  normX: number;
  normY: number;
  glowPrimary: string;
  glowSecondary: string;
  accentTextClass: string;
  onInteract: (nx: number, ny: number, trigger: boolean) => void;
  onRelease: () => void;
}

const TacticalXYPad: React.FC<SingleXYPadProps> = ({
  title,
  subtitle,
  xAxisLabel,
  yAxisLabel,
  normX,
  normY,
  glowPrimary,
  glowSecondary,
  accentTextClass,
  onInteract,
  onRelease,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDraggingRef = useRef(false);
  const trailRef = useRef<{ x: number; y: number }[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo((w * i) / 4, 0);
      ctx.lineTo((w * i) / 4, h);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, (h * i) / 4);
      ctx.lineTo(w, (h * i) / 4);
      ctx.stroke();
    }

    const clampedX = Math.max(0.04, Math.min(0.96, normX));
    const clampedY = Math.max(0.04, Math.min(0.96, normY));
    const px = clampedX * w;
    const py = (1 - clampedY) * h;

    trailRef.current = [...trailRef.current.slice(-10), { x: px, y: py }];

    if (trailRef.current.length > 1) {
      ctx.beginPath();
      for (let i = 0; i < trailRef.current.length; i++) {
        const pt = trailRef.current[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = glowSecondary;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.strokeStyle = glowSecondary;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
    ctx.stroke();

    const radGrad = ctx.createRadialGradient(px, py, 2, px, py, 24);
    radGrad.addColorStop(0, glowPrimary);
    radGrad.addColorStop(0.45, glowSecondary);
    radGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = radGrad;
    ctx.beginPath();
    ctx.arc(px, py, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
  }, [normX, normY, glowPrimary, glowSecondary]);

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>, trigger: boolean) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    onInteract(nx, ny, trigger);
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 shadow-xl flex flex-col justify-between">
      <div className="flex items-center justify-between mb-1.5">
        <span className={`font-mono text-[11px] uppercase tracking-wider font-bold ${accentTextClass}`}>
          {title}
        </span>
        <span className="text-[10px] font-mono text-slate-400">{subtitle}</span>
      </div>

      <div className="relative">
        <canvas
          ref={canvasRef}
          width={320}
          height={180}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            isDraggingRef.current = true;
            handlePointer(e, true);
          }}
          onPointerMove={(e) => {
            if (!isDraggingRef.current) return;
            handlePointer(e, false);
          }}
          onPointerUp={(e) => {
            if (isDraggingRef.current) {
              isDraggingRef.current = false;
              onRelease();
            }
            e.currentTarget.releasePointerCapture(e.pointerId);
          }}
          className="w-full h-44 rounded-xl border border-slate-800/90 bg-slate-950 cursor-crosshair touch-none"
        />
        <span className="pointer-events-none absolute bottom-1.5 right-2 text-[10px] font-mono text-slate-300/85 bg-slate-950/70 px-1.5 py-0.5 rounded">
          X: {xAxisLabel} →
        </span>
        <span className="pointer-events-none absolute top-1.5 left-2 text-[10px] font-mono text-slate-300/85 bg-slate-950/70 px-1.5 py-0.5 rounded">
          ↑ Y: {yAxisLabel}
        </span>
      </div>
    </div>
  );
};

// Fix: Add clean, clutter-free SmartXYMorphPad with instant 3-mode tab switching
interface SmartXYMorphPadProps {
  patch: SynthPatch;
  onMorphXY: (pad: XYPadTarget, normX: number, normY: number, triggerSound: boolean) => void;
  onReleaseTrigger: () => void;
}

export const SmartXYMorphPad: React.FC<SmartXYMorphPadProps> = ({
  patch,
  onMorphXY,
  onReleaseTrigger,
}) => {
  const [padMode, setPadMode] = useState<XYPadTarget>('timbre');

  const avgInstVol =
    patch.instrumentLayers.length > 0
      ? patch.instrumentLayers.reduce((s, l) => s + l.volume, 0) / patch.instrumentLayers.length
      : 0.5;
  const avgInstTimbre =
    patch.instrumentLayers.length > 0
      ? patch.instrumentLayers.reduce((s, l) => s + l.timbre, 0) / patch.instrumentLayers.length
      : 0.5;

  const padConfig = {
    timbre: {
      title: 'XY 패드 · 날카로움 & 금속 타격감',
      xAxis: '날카로움·컷오프',
      yAxis: 'FM 금속성·왜곡',
      nx: (patch.filterEnd - 60) / (12000 - 60),
      ny: (patch.fmDepth / 2500) * 0.6 + patch.drive * 0.4,
      glow1: 'rgba(251, 191, 36, 0.95)',
      glow2: 'rgba(6, 182, 212, 0.45)',
      accent: 'text-amber-300',
    },
    harmony: {
      title: 'XY 패드 · 악기 배음 & 화음 넓이',
      xAxis: '악기 볼륨 밀도',
      yAxis: '배음 밝기·화음 폭',
      nx: avgInstVol,
      ny: patch.harmonicSpread * 0.5 + avgInstTimbre * 0.5,
      glow1: 'rgba(192, 132, 252, 0.95)',
      glow2: 'rgba(236, 72, 153, 0.45)',
      accent: 'text-violet-300',
    },
    chrono: {
      title: 'XY 패드 · 연타 속도 & 공간 울림',
      xAxis: '스트럼·연타 속도',
      yAxis: '메탈릭 공간 리버브',
      nx: (patch.arpRateHz - 4) / (48 - 4),
      ny: patch.reverbMix / 0.85,
      glow1: 'rgba(52, 211, 153, 0.95)',
      glow2: 'rgba(56, 189, 248, 0.45)',
      accent: 'text-emerald-300',
    },
  }[padMode];

  return (
    <div className="flex flex-col gap-2 h-full">
      <div className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
        <button
          type="button"
          onClick={() => setPadMode('timbre')}
          className={`py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
            padMode === 'timbre'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          1. 타격·예리함
        </button>
        <button
          type="button"
          onClick={() => setPadMode('harmony')}
          className={`py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
            padMode === 'harmony'
              ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          2. 악기·화음폭
        </button>
        <button
          type="button"
          onClick={() => setPadMode('chrono')}
          className={`py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
            padMode === 'chrono'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          3. 속도·공간감
        </button>
      </div>

      <TacticalXYPad
        title={padConfig.title}
        subtitle="드래그하면 즉시 소리 변형"
        xAxisLabel={padConfig.xAxis}
        yAxisLabel={padConfig.yAxis}
        normX={padConfig.nx}
        normY={padConfig.ny}
        glowPrimary={padConfig.glow1}
        glowSecondary={padConfig.glow2}
        accentTextClass={padConfig.accent}
        onInteract={(nx, ny, trig) => onMorphXY(padMode, nx, ny, trig)}
        onRelease={onReleaseTrigger}
      />
    </div>
  );
};

interface TripleXYDeckProps {
  patch: SynthPatch;
  onMorphXY: (pad: XYPadTarget, normX: number, normY: number, triggerSound: boolean) => void;
  onReleaseTrigger: () => void;
}

export const TripleXYDeck: React.FC<TripleXYDeckProps> = ({
  patch,
  onMorphXY,
  onReleaseTrigger,
}) => {
  const avgInstVol =
    patch.instrumentLayers.length > 0
      ? patch.instrumentLayers.reduce((s, l) => s + l.volume, 0) / patch.instrumentLayers.length
      : 0.5;
  const avgInstTimbre =
    patch.instrumentLayers.length > 0
      ? patch.instrumentLayers.reduce((s, l) => s + l.timbre, 0) / patch.instrumentLayers.length
      : 0.5;

  const pad1X = (patch.filterEnd - 60) / (12000 - 60);
  const pad1Y = (patch.fmDepth / 2500) * 0.6 + patch.drive * 0.4;

  const pad2X = avgInstVol;
  const pad2Y = patch.harmonicSpread * 0.5 + avgInstTimbre * 0.5;

  const pad3X = (patch.arpRateHz - 4) / (48 - 4);
  const pad3Y = patch.reverbMix / 0.85;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <TacticalXYPad
        title="XY 01 // 공격성 & 공기 스윕"
        subtitle="드래그 즉시 타격"
        xAxisLabel="공기 절단 컷오프"
        yAxisLabel="FM 금속·드라이브"
        normX={pad1X}
        normY={pad1Y}
        glowPrimary="rgba(251, 191, 36, 0.95)"
        glowSecondary="rgba(6, 182, 212, 0.45)"
        accentTextClass="text-amber-300"
        onInteract={(nx, ny, trig) => onMorphXY('timbre', nx, ny, trig)}
        onRelease={onReleaseTrigger}
      />

      <TacticalXYPad
        title="XY 02 // 악기 스택 볼륨 & 배음"
        subtitle="모든 악기 동시 모핑"
        xAxisLabel="악기 스택 전체 볼륨"
        yAxisLabel="배음 밝기·화음 폭"
        normX={pad2X}
        normY={pad2Y}
        glowPrimary="rgba(192, 132, 252, 0.95)"
        glowSecondary="rgba(236, 72, 153, 0.45)"
        accentTextClass="text-violet-300"
        onInteract={(nx, ny, trig) => onMorphXY('harmony', nx, ny, trig)}
        onRelease={onReleaseTrigger}
      />

      <TacticalXYPad
        title="XY 03 // 아르페지오 & 공간감"
        subtitle="연타 속도·리버브"
        xAxisLabel="아르페지오 속도"
        yAxisLabel="메탈릭 공간 리버브"
        normX={pad3X}
        normY={pad3Y}
        glowPrimary="rgba(52, 211, 153, 0.95)"
        glowSecondary="rgba(56, 189, 248, 0.45)"
        accentTextClass="text-emerald-300"
        onInteract={(nx, ny, trig) => onMorphXY('chrono', nx, ny, trig)}
        onRelease={onReleaseTrigger}
      />
    </div>
  );
};

interface FrequencyGuidePanelProps {
  patch: SynthPatch;
  onFocusFrequencyZone: (minHz: number, maxHz: number) => void;
  onChangeEQ: (band: 'subWeightDb' | 'midBiteDb' | 'airShimmerDb', val: number) => void;
}

export const FrequencyGuidePanel: React.FC<FrequencyGuidePanelProps> = ({
  patch,
  onFocusFrequencyZone,
  onChangeEQ,
}) => {
  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KnobSlider
          label="초저역·타격 중량감 EQ (20–180Hz)"
          value={patch.subWeightDb}
          min={-12}
          max={12}
          step={0.5}
          unit="dB"
          accent="fuchsia"
          formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`}
          onChange={(v) => onChangeEQ('subWeightDb', v)}
        />
        <KnobSlider
          label="중고역 금속 어택·선명도 EQ (0.8–2.8kHz)"
          value={patch.midBiteDb}
          min={-12}
          max={12}
          step={0.5}
          unit="dB"
          accent="emerald"
          formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`}
          onChange={(v) => onChangeEQ('midBiteDb', v)}
        />
        <KnobSlider
          label="초고역 참격·크리스탈 공기감 EQ (5.5kHz+)"
          value={patch.airShimmerDb}
          min={-12}
          max={12}
          step={0.5}
          unit="dB"
          accent="cyan"
          formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`}
          onChange={(v) => onChangeEQ('airShimmerDb', v)}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {FREQUENCY_ZONES.map((zone) => (
          <button
            key={zone.id}
            type="button"
            onClick={() => onFocusFrequencyZone(zone.minHz, zone.maxHz)}
            className="text-left p-3 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/40 transition-all group"
          >
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-xs font-bold text-white group-hover:text-cyan-300 transition-colors">
                {zone.title}
              </span>
              <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded border ${zone.badgeColor}`}>
                {zone.rangeLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug mb-1">{zone.feeling}</p>
            <p className="text-[10px] text-slate-500 font-mono">예: {zone.weaponExamples}</p>
          </button>
        ))}
      </div>
    </div>
  );
};
