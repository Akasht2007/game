import { Home, RotateCcw, Trophy } from 'lucide-react';
import { RunStats } from '../game/types';

interface GameOverModalProps {
  stats: RunStats;
  onPlayAgain: () => void;
  onTitleMenu: () => void;
}

export function GameOverModal({
  stats,
  onPlayAgain,
  onTitleMenu,
}: GameOverModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-[#111730] border border-white/15 p-6 sm:p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="gameover-title"
              className="font-display text-4xl sm:text-5xl font-extrabold tracking-wide text-slate-100 leading-none"
            >
              Run Complete
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              {stats.zoneReached} · {stats.mode === 'turbo' ? 'Turbo Mode' : 'Classic Mode'}
            </p>
          </div>
          {stats.isNewBest && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 pt-1">
              <Trophy className="h-4 w-4" />
              <span>New Best</span>
            </span>
          )}
        </div>

        {/* Primary Score Readout */}
        <div className="mt-6 flex items-baseline justify-between border-y border-white/10 py-4">
          <div>
            <div className="text-xs font-medium text-slate-400">Final Score</div>
            <div className="font-display text-5xl font-extrabold text-amber-400 font-mono-num leading-none mt-1">
              {stats.score.toLocaleString()}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs font-medium text-slate-400">Best Score</div>
            <div className="text-xl font-bold text-slate-100 font-mono-num mt-1">
              {stats.bestScore.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Run Breakdown Grid */}
        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Distance</span>
            <span className="font-semibold text-slate-100 font-mono-num">
              {stats.distanceMeters}m
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Reels</span>
            <span className="font-semibold text-slate-100 font-mono-num">
              {stats.reelsCollected}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Smashed</span>
            <span className="font-semibold text-slate-100 font-mono-num">
              {stats.obstaclesSmashed}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Max Combo</span>
            <span className="font-semibold text-slate-100 font-mono-num">
              x{stats.maxCombo}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-7 flex items-center gap-3">
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 text-sm font-bold text-slate-950 hover:bg-amber-400 active:scale-[0.98] transition-all focus-visible:outline-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Play Again</span>
          </button>
          <button
            type="button"
            onClick={onTitleMenu}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-slate-800 border border-white/10 px-5 text-sm font-semibold text-slate-200 hover:bg-slate-700 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Home className="h-4 w-4" />
            <span>Title Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
}
