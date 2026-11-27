import React, { useState } from 'react';
import { Music } from 'lucide-react';

interface PlayableKeyboardProps {
  onPlaySemitone: (semitones: number) => void;
  stackSummary: string;
  chordLabel: string;
}

const KEYS: { note: string; semi: number; isSharp: boolean }[] = [
  { note: 'C', semi: -5, isSharp: false },
  { note: 'C#', semi: -4, isSharp: true },
  { note: 'D', semi: -3, isSharp: false },
  { note: 'D#', semi: -2, isSharp: true },
  { note: 'E', semi: -1, isSharp: false },
  { note: 'F (원음)', semi: 0, isSharp: false },
  { note: 'F#', semi: 1, isSharp: true },
  { note: 'G', semi: 2, isSharp: false },
  { note: 'G#', semi: 3, isSharp: true },
  { note: 'A', semi: 4, isSharp: false },
  { note: 'A#', semi: 5, isSharp: true },
  { note: 'B', semi: 6, isSharp: false },
  { note: 'C+', semi: 7, isSharp: false },
];

export const PlayableKeyboard: React.FC<PlayableKeyboardProps> = ({
  onPlaySemitone,
  stackSummary,
  chordLabel,
}) => {
  const [activeSemi, setActiveSemi] = useState<number | null>(null);

  const triggerNote = (semi: number) => {
    setActiveSemi(semi);
    onPlaySemitone(semi);
    window.setTimeout(() => {
      setActiveSemi((curr) => (curr === semi ? null : curr));
    }, 180);
  };

  return (
    <div className="bg-slate-900/90 border border-violet-500/25 rounded-2xl p-3.5 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <Music className="w-4 h-4 text-violet-400" />
          <span className="text-xs font-bold text-white">
            음정 · 화음 건반 오디션 패드
          </span>
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            (현재 쌓인 레이어 스택 전체를 음정별로 연주합니다)
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30">
            {stackSummary}
          </span>
          <span className="px-2 py-0.5 rounded bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30">
            {chordLabel.split(' ')[0]}
          </span>
        </div>
      </div>

      <div className="flex items-stretch gap-1 overflow-x-auto pb-1">
        {KEYS.map((k) => {
          const isPressed = activeSemi === k.semi;
          const isRoot = k.semi === 0;
          return (
            <button
              key={k.semi}
              type="button"
              onClick={() => triggerNote(k.semi)}
              className={`flex-1 min-w-[44px] py-2.5 px-1 rounded-xl border font-mono transition-all flex flex-col items-center justify-between gap-1 select-none active:scale-95 ${
                isPressed
                  ? 'bg-violet-500 text-slate-950 border-violet-300 shadow-lg shadow-violet-500/30'
                  : k.isSharp
                    ? 'bg-slate-950 text-slate-300 border-slate-800 hover:border-violet-400/50 hover:bg-slate-900'
                    : isRoot
                      ? 'bg-cyan-950/60 text-cyan-200 border-cyan-500/50 hover:bg-cyan-900/50'
                      : 'bg-slate-800/80 text-slate-100 border-slate-700 hover:border-cyan-400/50 hover:bg-slate-800'
              }`}
            >
              <span className="text-[10px] opacity-65">{k.semi > 0 ? `+${k.semi}` : k.semi}</span>
              <span className="text-xs font-bold">{k.note}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
