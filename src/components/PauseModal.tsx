import { Play, RotateCcw, Home } from 'lucide-react';

interface PauseModalProps {
  score: number;
  distanceMeters: number;
  onResume: () => void;
  onRestart: () => void;
  onTitleMenu: () => void;
}

export function PauseModal({
  score,
  distanceMeters,
  onResume,
  onRestart,
  onTitleMenu,
}: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#111730] border border-white/15 p-6 shadow-2xl">
        <h2
          id="pause-title"
          className="font-display text-4xl font-extrabold tracking-wide text-slate-100"
        >
          Run Paused
        </h2>
        <div className="mt-2 flex items-center gap-2 text-sm text-slate-300 font-mono-num">
          <span>Score: {score.toLocaleString()}</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span>{distanceMeters}m</span>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-slate-950" />
            <span>Resume</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-800 border border-white/10 px-5 text-sm font-semibold text-slate-100 hover:bg-slate-700 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Restart</span>
          </button>
          <button
            type="button"
            onClick={onTitleMenu}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-transparent border border-white/10 px-5 text-sm font-semibold text-slate-300 hover:bg-white/5 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 cursor-pointer"
          >
            <Home className="h-4 w-4" />
            <span>Title Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
}
