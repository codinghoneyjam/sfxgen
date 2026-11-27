import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Crosshair,
  Disc,
  GitBranch,
  Layers,
  MousePointerClick,
  Move,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  ARP_LABELS,
  CHORD_LABELS,
  INSTRUMENT_SHORT_BADGE,
  SEMITONE_INTERVAL_OPTIONS,
} from '../constants';
import {
  ArpPattern,
  ChordVoicing,
  InstrumentLayer,
  SoloTarget,
  SoundBlockTemplate,
  StudioMode,
  SynthPatch,
} from '../types';
import { KnobSlider } from './KnobSlider';

export interface StageBlockNode {
  uid: string;
  kind: 'transient' | 'core' | 'noise' | 'instrument';
  instId?: string;
  label: string;
  subLabel: string;
  delaySec: number; // 0 ~ 0.35s
  volume: number;   // 0 ~ 1
  fillHex: string;
  strokeHex: string;
}

interface FusionStageProps {
  studioMode: StudioMode;
  patch: SynthPatch;
  onSwitchMode: (mode: StudioMode) => void;
  onDropBlock: (block: SoundBlockTemplate, delaySec: number, volume: number) => void;
  onMoveStageNode: (uid: string, delaySec: number, volume: number, trigger: boolean) => void;
  onRemoveStageNode: (uid: string) => void;
  onAuditionSingle: (target: SoloTarget) => void;
  onSimplifyToSingleNode: (uid: string) => void;
  onClearAllBlocks: () => void;
  onUpdatePatch: <K extends keyof SynthPatch,>(key: K, value: SynthPatch[K]) => void;
  onUpdateInstrumentLayer: (id: string, partial: Partial<InstrumentLayer>) => void;
  onSaveLayerAsPreset: (layer: InstrumentLayer) => void;
  onFire: () => void;
}

const TRANSIENT_NAMES: Record<SynthPatch['transientType'], string> = {
  twang: '카본 활 시위',
  metallic: '초진동 도검 강철',
  zap: '고전압 아크 스파크',
  click: '레일건 노리쇠 격발',
  none: '물리 타격 없음',
};

const SVG_WIDTH = 760;
const SVG_HEIGHT = 260;
const PAD_X = 64;
const PAD_Y = 34;

export const FusionStage: React.FC<FusionStageProps> = ({
  studioMode,
  patch,
  onSwitchMode,
  onDropBlock,
  onMoveStageNode,
  onRemoveStageNode,
  onAuditionSingle,
  onSimplifyToSingleNode,
  onClearAllBlocks,
  onUpdatePatch,
  onUpdateInstrumentLayer,
  onSaveLayerAsPreset,
  onFire,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedNodeUid, setSelectedNodeUid] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingNodeRef = useRef<string | null>(null);

  // 현재 활성화된 사운드 블록 노드 목록 생성
  const nodes: StageBlockNode[] = [];

  if (patch.transientEnabled && patch.transientType !== 'none') {
    nodes.push({
      uid: 'weapon-transient',
      kind: 'transient',
      label: TRANSIENT_NAMES[patch.transientType],
      subLabel: `${Math.round(patch.transientPitch)}Hz`,
      delaySec: patch.transientDelay ?? 0,
      volume: patch.transientMix,
      fillHex: '#881337',
      strokeHex: '#fb7185',
    });
  }

  if (patch.coreEnabled) {
    nodes.push({
      uid: 'weapon-core',
      kind: 'core',
      label: '신스 에너지 코어',
      subLabel: `${patch.waveform.toUpperCase()} · ${Math.round(patch.startFreq)}Hz`,
      delaySec: patch.coreDelay,
      volume: patch.tonalMix,
      fillHex: '#164e63',
      strokeHex: '#22d3ee',
    });
  }

  if (patch.noiseEnabled) {
    nodes.push({
      uid: 'weapon-noise',
      kind: 'noise',
      label: patch.filterCurve === 'bell' ? '검기 · 화살 바람' : '플라즈마 폭발 파열',
      subLabel: `컷오프 ${Math.round(patch.filterEnd)}Hz`,
      delaySec: patch.noiseDelay ?? patch.coreDelay,
      volume: patch.noiseMix,
      fillHex: '#78350f',
      strokeHex: '#fbbf24',
    });
  }

  patch.instrumentLayers.forEach((layer) => {
    if (!layer.enabled) return;
    nodes.push({
      uid: `inst-${layer.id}`,
      kind: 'instrument',
      instId: layer.id,
      label: layer.name,
      subLabel: `${INSTRUMENT_SHORT_BADGE[layer.model]} (${layer.octave >= 0 ? `+${layer.octave}` : layer.octave}oct)`,
      delaySec: layer.delaySec,
      volume: layer.volume,
      fillHex: '#4c1d95',
      strokeHex: '#c084fc',
    });
  });

  const primarySingleNode = nodes[0] || null;
  const activeSelectedNode =
    nodes.find((n) => n.uid === selectedNodeUid) || nodes[nodes.length - 1] || null;
  const selectedInstLayer =
    activeSelectedNode?.kind === 'instrument' && activeSelectedNode.instId
      ? patch.instrumentLayers.find((l) => l.id === activeSelectedNode.instId) || null
      : null;

  const clientToStageCoords = (clientX: number, clientY: number, el: Element) => {
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / (rect.width || 1)));
    const ny = Math.max(0.08, Math.min(1, 1 - (clientY - rect.top) / (rect.height || 1)));
    return {
      delaySec: Number((nx * 0.35).toFixed(3)),
      volume: Number(ny.toFixed(2)),
    };
  };

  const handleHtmlDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const raw = e.dataTransfer.getData('application/cybersfx-block');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as SoundBlockTemplate;
      if (studioMode === 'single') {
        onDropBlock(parsed, 0, 0.9);
      } else {
        const { delaySec, volume } = clientToStageCoords(e.clientX, e.clientY, e.currentTarget);
        onDropBlock(parsed, delaySec, volume);
      }
    } catch {
      // Ignore invalid drag payload
    }
  };

  const nodeToSoloTarget = (node: StageBlockNode): SoloTarget => {
    if (node.kind === 'transient') return { kind: 'transient' };
    if (node.kind === 'core') return { kind: 'core' };
    if (node.kind === 'noise') return { kind: 'noise' };
    if (node.instId) return { kind: 'instrument', id: node.instId };
    return null;
  };

  // 단일 음 모드에서 통합 음정·톤 슬라이더 계산
  const singlePitchValue =
    primarySingleNode?.kind === 'transient'
      ? patch.transientPitch
      : primarySingleNode?.kind === 'noise'
        ? patch.filterEnd
        : patch.startFreq;

  const singlePitchMax =
    primarySingleNode?.kind === 'noise'
      ? 10000
      : primarySingleNode?.kind === 'transient'
        ? 2400
        : 2000;

  const handleSinglePitchChange = (hz: number) => {
    if (primarySingleNode?.kind === 'transient') {
      onUpdatePatch('transientPitch', hz);
    } else if (primarySingleNode?.kind === 'noise') {
      onUpdatePatch('filterEnd', hz);
    } else {
      onUpdatePatch('startFreq', hz);
      if (patch.pitchCurve === 'linear' || patch.instrumentLayers.length > 0) {
        onUpdatePatch('endFreq', hz);
      }
    }
  };

  const singleDecayValue =
    primarySingleNode?.kind === 'instrument' && primarySingleNode.instId
      ? patch.instrumentLayers.find((l) => l.id === primarySingleNode.instId)?.decay ?? patch.duration
      : primarySingleNode?.kind === 'noise'
        ? patch.noiseDecay
        : patch.duration;

  const handleSingleDecayChange = (sec: number) => {
    onUpdatePatch('duration', sec);
    if (primarySingleNode?.kind === 'instrument' && primarySingleNode.instId) {
      onUpdateInstrumentLayer(primarySingleNode.instId, { decay: sec });
    } else if (primarySingleNode?.kind === 'noise') {
      onUpdatePatch('noiseDecay', sec);
    }
  };

  return (
    <section className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 shadow-2xl flex flex-col gap-4">
      {/* Top Mode Switcher Bar: 단일 음 집중 조합 vs 드래그&드롭 멀티 합성 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onSwitchMode('single')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              studioMode === 'single'
                ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Disc className="w-4 h-4" />
            <span>음 1개로만 조합 (단일음 집중)</span>
          </button>

          <button
            type="button"
            onClick={() => onSwitchMode('multi')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              studioMode === 'multi'
                ? 'bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Move className="w-4 h-4" />
            <span>드래그&드롭 멀티 합성 ({nodes.length}개)</span>
          </button>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          {studioMode === 'multi' && nodes.length > 0 && (
            <button
              type="button"
              onClick={onClearAllBlocks}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-rose-950/50 border border-slate-800 hover:border-rose-500/40 text-xs text-slate-400 hover:text-rose-300 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>캔버스 비우기</span>
            </button>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODE 1: SINGLE SOUND FOCUS COMBINER (음 하나로만 깔끔하게 조합!)      */}
      {/* ===================================================================== */}
      {studioMode === 'single' ? (
        <div className="flex flex-col gap-4">
          {/* Multiple sounds active notice -> 1-click isolate */}
          {nodes.length > 1 && (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-950/30 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-amber-200">
                현재 프리셋에 {nodes.length}개의 소리가 섞여 있습니다. 남길 소리 1개를 선택하거나 왼쪽 블록을 클릭하세요:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {nodes.map((n) => (
                  <button
                    key={n.uid}
                    type="button"
                    onClick={() => onSimplifyToSingleNode(n.uid)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-xs font-bold"
                  >
                    [{n.label}] 하나만 남기기
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Drop Zone for Single Sound */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleHtmlDrop}
            className={`rounded-2xl border-2 border-dashed p-5 transition-all flex flex-col sm:flex-row items-center justify-between gap-4 ${
              isDragOver
                ? 'border-cyan-400 bg-cyan-950/35 scale-[1.01]'
                : 'border-cyan-500/35 bg-slate-950/80'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center flex-shrink-0">
                <Sparkles className="w-6 h-6 text-cyan-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                    SINGLE CORE SOUND
                  </span>
                  <span className="text-xs text-slate-400">
                    왼쪽 재료 블록을 클릭하거나 이곳에 드래그하세요
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white mt-1">
                  {primarySingleNode ? primarySingleNode.label : '선택된 소리 없음 (왼쪽에서 클릭!)'}
                </h3>
                {primarySingleNode && (
                  <p className="text-xs font-mono text-cyan-300/90 mt-0.5">
                    원음 특성: {primarySingleNode.subLabel} · 다른 잡음 없이 이 소리 하나로만 화음·연타를 만듭니다
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onFire}
              className="px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-2 shadow-lg shadow-cyan-500/20 active:scale-95 transition-all whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4" />
              <span>이 조합 바로 듣기</span>
            </button>
          </div>

          {/* Step 1 & Step 2: One-Click Chord Stacking & Strum/Arpeggio Pattern */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Step 1: Chord Voicing Chips */}
            <div className="bg-slate-950/85 border border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-bold text-violet-300 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  1단계 · 이 소리 하나로 화음 쌓기
                </span>
                <span className="text-[10px] text-slate-400">클릭 즉시 청음</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {(Object.keys(CHORD_LABELS) as ChordVoicing[]).map((chord) => {
                  const isSelected = patch.chordType === chord;
                  return (
                    <button
                      key={chord}
                      type="button"
                      onClick={() => {
                        onUpdatePatch('chordType', chord);
                        setTimeout(onFire, 10);
                      }}
                      className={`px-2.5 py-2 rounded-xl text-left border text-xs transition-all ${
                        isSelected
                          ? 'bg-violet-500/25 border-violet-400 text-white font-bold shadow'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="truncate">{CHORD_LABELS[chord].split(' (')[0]}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {CHORD_LABELS[chord].split(' (')[1]?.replace(')', '') || ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Strum & Arpeggio Pattern Chips */}
            <div className="bg-slate-950/85 border border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-bold text-fuchsia-300 flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5" />
                  2단계 · 펼침 · 연타 방식 (스트럼 / 아르페지오)
                </span>
                <span className="text-[10px] text-slate-400">단일음도 연속 발사 가능</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {(Object.keys(ARP_LABELS) as ArpPattern[]).map((arp) => {
                  const isSelected = patch.arpMode === arp;
                  return (
                    <button
                      key={arp}
                      type="button"
                      onClick={() => {
                        onUpdatePatch('arpMode', arp);
                        if (arp !== 'chord' && patch.arpSteps < 4) {
                          onUpdatePatch('arpSteps', 5);
                        }
                        setTimeout(onFire, 10);
                      }}
                      className={`px-2.5 py-2 rounded-xl text-left border text-xs transition-all ${
                        isSelected
                          ? 'bg-fuchsia-500/25 border-fuchsia-400 text-white font-bold shadow'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="truncate">{ARP_LABELS[arp].split(' (')[0]}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {ARP_LABELS[arp].split(' (')[1]?.replace(')', '') || '연속 패턴'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Step 3: Super Simple 4 Core Sliders */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 bg-slate-950/75 border border-slate-800 rounded-xl p-3.5">
            <KnobSlider
              label="음정 · 톤 높낮이"
              value={singlePitchValue}
              min={45}
              max={singlePitchMax}
              step={5}
              unit="Hz"
              accent="cyan"
              onChange={handleSinglePitchChange}
            />
            <KnobSlider
              label="울림 길이 (여운)"
              value={singleDecayValue}
              min={0.1}
              max={2.6}
              step={0.02}
              unit="s"
              accent="violet"
              onChange={handleSingleDecayChange}
            />
            <KnobSlider
              label="연타 · 스트럼 빠르기"
              value={patch.arpRateHz}
              min={6}
              max={45}
              step={1}
              unit="Hz"
              accent="fuchsia"
              onChange={(v) => onUpdatePatch('arpRateHz', v)}
            />
            <KnobSlider
              label="공간 울림 (리버브)"
              value={patch.reverbMix}
              min={0}
              max={0.85}
              step={0.01}
              accent="emerald"
              onChange={(v) => onUpdatePatch('reverbMix', v)}
            />
          </div>
        </div>
      ) : (
        /* ===================================================================== */
        /* MODE 2: 2D DRAG & DROP MULTI-SOUND CANVAS (드래그&드롭 멀티 합성)       */
        /* ===================================================================== */
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <MousePointerClick className="w-4 h-4 text-violet-400" />
              <span>
                왼쪽 소리 블록을 캔버스에 <strong>드래그 앤 드롭</strong>하거나 <strong>탭해서 추가</strong>하세요.
                블록을 <strong className="text-cyan-300">좌우로 끌면 발음 시간차</strong>,{' '}
                <strong className="text-amber-300">위아래로 끌면 볼륨</strong>이 조절됩니다. 모바일에서도
                손가락으로 블록을 끌어 이동할 수 있습니다.
              </span>
            </div>
          </div>

          {/* 2D Interactive SVG Drop & Drag Stage */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleHtmlDrop}
            className={`relative rounded-2xl border-2 overflow-hidden transition-all ${
              isDragOver
                ? 'border-violet-400 bg-violet-950/30 shadow-lg shadow-violet-500/20'
                : 'border-slate-800 bg-slate-950'
            }`}
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              onPointerMove={(e) => {
                if (!draggingNodeRef.current || !svgRef.current) return;
                const { delaySec, volume } = clientToStageCoords(
                  e.clientX,
                  e.clientY,
                  svgRef.current
                );
                onMoveStageNode(draggingNodeRef.current, delaySec, volume, false);
              }}
              onPointerUp={() => {
                if (draggingNodeRef.current) {
                  draggingNodeRef.current = null;
                  onFire();
                }
              }}
              onPointerLeave={() => {
                if (draggingNodeRef.current) {
                  draggingNodeRef.current = null;
                  onFire();
                }
              }}
              className="w-full h-60 sm:h-64 select-none touch-none"
            >
              {/* Background Timing Columns */}
              {[0, 0.1, 0.2, 0.3].map((sec) => {
                const x = PAD_X + (sec / 0.35) * (SVG_WIDTH - PAD_X * 2);
                return (
                  <g key={sec}>
                    <line
                      x1={x}
                      y1={18}
                      x2={x}
                      y2={SVG_HEIGHT - 24}
                      stroke="rgba(51, 65, 85, 0.5)"
                      strokeDasharray={sec === 0 ? undefined : '4 4'}
                      strokeWidth={sec === 0 ? 2 : 1}
                    />
                    <text
                      x={x + 4}
                      y={SVG_HEIGHT - 8}
                      fill="rgba(148, 163, 184, 0.8)"
                      fontSize="11"
                      fontFamily="monospace"
                    >
                      {sec === 0 ? '0ms (즉시 타격)' : `+${Math.round(sec * 1000)}ms 여운`}
                    </text>
                  </g>
                );
              })}

              {/* Horizontal Volume Grid Lines */}
              {[0.25, 0.5, 0.75, 1.0].map((vol) => {
                const y = PAD_Y + (1 - vol) * (SVG_HEIGHT - PAD_Y * 2 - 10);
                return (
                  <g key={vol}>
                    <line
                      x1={PAD_X - 20}
                      y1={y}
                      x2={SVG_WIDTH - 24}
                      y2={y}
                      stroke="rgba(30, 41, 59, 0.75)"
                      strokeWidth="1"
                    />
                    <text
                      x={10}
                      y={y + 4}
                      fill="rgba(100, 116, 139, 0.85)"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {Math.round(vol * 100)}%
                    </text>
                  </g>
                );
              })}

              {/* Empty Canvas Hint */}
              {nodes.length === 0 && (
                <text
                  x={SVG_WIDTH / 2}
                  y={SVG_HEIGHT / 2}
                  textAnchor="middle"
                  fill="rgba(148, 163, 184, 0.8)"
                  fontSize="14"
                  fontWeight="bold"
                >
                  왼쪽 소리 재료 블록을 이곳으로 드래그하거나 클릭해서 추가하세요!
                </text>
              )}

              {/* Connection Beams + Draggable Sound Block Pills */}
              {nodes.map((node, idx) => {
                const nx = Math.max(0, Math.min(1, node.delaySec / 0.35));
                const ny = Math.max(0.08, Math.min(1, node.volume));
                const cx = PAD_X + nx * (SVG_WIDTH - PAD_X * 2);
                const cy = PAD_Y + (1 - ny) * (SVG_HEIGHT - PAD_Y * 2 - 10);
                // Slight vertical offset if two nodes sit on exact same spot
                const nudgeY = (idx % 3 - 1) * 4;
                const finalY = Math.max(28, Math.min(SVG_HEIGHT - 38, cy + nudgeY));
                const isSelected = activeSelectedNode?.uid === node.uid;

                return (
                  <g
                    key={node.uid}
                    transform={`translate(${cx}, ${finalY})`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.currentTarget as Element).setPointerCapture(e.pointerId);
                      setSelectedNodeUid(node.uid);
                      draggingNodeRef.current = node.uid;
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    {/* Stem down to timeline */}
                    <line
                      x1={0}
                      y1={18}
                      x2={0}
                      y2={SVG_HEIGHT - 24 - finalY}
                      stroke={node.strokeHex}
                      strokeOpacity="0.35"
                      strokeDasharray="2 3"
                    />

                    {/* Outer Selection Halo */}
                    {isSelected && (
                      <rect
                        x={-72}
                        y={-24}
                        width={144}
                        height={48}
                        rx={14}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2"
                        strokeOpacity="0.85"
                      />
                    )}

                    {/* Node Pill Body */}
                    <rect
                      x={-68}
                      y={-20}
                      width={136}
                      height={40}
                      rx={11}
                      fill={node.fillHex}
                      fillOpacity="0.92"
                      stroke={node.strokeHex}
                      strokeWidth={isSelected ? '2.2' : '1.4'}
                    />

                    <text
                      x={0}
                      y={-3}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="11.5"
                      fontWeight="bold"
                    >
                      {node.label.slice(0, 11)}
                    </text>

                    <text
                      x={0}
                      y={12}
                      textAnchor="middle"
                      fill="rgba(226, 232, 240, 0.85)"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      +{Math.round(node.delaySec * 1000)}ms · {Math.round(node.volume * 100)}%
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Selected Block Quick Inspector + Global Harmony Row */}
          {activeSelectedNode && (
            <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-bold text-white">
                  선택된 블록: {activeSelectedNode.label}
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  ({activeSelectedNode.subLabel})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {selectedInstLayer && (
                  <select
                    value={selectedInstLayer.semitoneOffset}
                    aria-label="선택된 악기 블록 화음 간격"
                    onChange={(e) =>
                      onUpdateInstrumentLayer(selectedInstLayer.id, {
                        semitoneOffset: parseInt(e.target.value, 10),
                      })
                    }
                    className="bg-slate-900 border border-violet-500/40 rounded-lg px-2 py-1 text-[11px] text-violet-200 outline-none"
                  >
                    {SEMITONE_INTERVAL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => onAuditionSingle(nodeToSoloTarget(activeSelectedNode))}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200"
                >
                  <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>이 블록만 듣기</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSimplifyToSingleNode(activeSelectedNode.uid)}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-[11px] font-semibold"
                >
                  이 소리 1개만 남기기
                </button>

                {selectedInstLayer && (
                  <button
                    type="button"
                    onClick={() => onSaveLayerAsPreset(selectedInstLayer)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>내 악기로 저장</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onRemoveStageNode(activeSelectedNode.uid)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-rose-950/60 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 text-[11px]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>빼기</span>
                </button>
              </div>
            </div>
          )}

          {/* Compact Harmony & Arp Bar for Multi Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-950/75 border border-slate-800 rounded-xl p-3 items-end">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">합주 화음 스케일</label>
              <select
                value={patch.chordType}
                onChange={(e) => {
                  onUpdatePatch('chordType', e.target.value as ChordVoicing);
                  setTimeout(onFire, 10);
                }}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-violet-200 outline-none"
              >
                {(Object.keys(CHORD_LABELS) as ChordVoicing[]).map((ch) => (
                  <option key={ch} value={ch}>
                    {CHORD_LABELS[ch]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1">발사 패턴 (스트럼·아르페지오)</label>
              <select
                value={patch.arpMode}
                onChange={(e) => {
                  const mode = e.target.value as ArpPattern;
                  onUpdatePatch('arpMode', mode);
                  if (mode !== 'chord' && patch.arpSteps < 4) {
                    onUpdatePatch('arpSteps', 5);
                  }
                  setTimeout(onFire, 10);
                }}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-fuchsia-200 outline-none"
              >
                {(Object.keys(ARP_LABELS) as ArpPattern[]).map((am) => (
                  <option key={am} value={am}>
                    {ARP_LABELS[am]}
                  </option>
                ))}
              </select>
            </div>

            <KnobSlider
              label="전체 기준 음정 (Root Hz)"
              value={patch.startFreq}
              min={40}
              max={1800}
              step={2}
              unit="Hz"
              accent="cyan"
              onChange={(v) => onUpdatePatch('startFreq', v)}
            />
          </div>
        </div>
      )}
    </section>
  );
};
