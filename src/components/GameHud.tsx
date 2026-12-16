import { Heart, Pause, Shield, Volume2, VolumeX, Zap } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onJumpPress: () => void;
  onJumpRelease: () => void;
  onSlidePress: () => void;
  onSlideRelease: () => void;
  onDashPress: () => void;
}

export function GameHud({
  hud,
  muted,
  onToggleMute,
  onPause,
  onJumpPress,
  onJumpRelease,
  onSlidePress,
  onSlideRelease,
  onDashPress,
}: GameHudProps) {
  const dashPct = Math.round(hud.dashCharge * 100);
  const dashReady = hud.dashCharge >= 1;
  const chaiPct =
    hud.chaiFeverDuration > 0
      ? Math.max(0, Math.min(100, (hud.chaiFeverTimer / hud.chaiFeverDuration) * 100))
      : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6 select-none">
      {/* Top Perimeter HUD */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Score, Distance & Zone */}
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-4xl sm:text-5xl font-extrabold tracking-wide text-[#FEF3C7] font-mono-num leading-none drop-shadow-sm">
              {hud.score.toLocaleString()}
            </span>
            {hud.combo > 1 && (
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-amber-400 font-mono-num leading-none">
                x{hud.combo}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-300 font-mono-num">
            <span>{hud.distanceMeters}m</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>Best {hud.bestScore.toLocaleString()}</span>
            <span aria-hidden="true" className="hidden sm:inline text-slate-500">·</span>
            <span className="hidden sm:inline text-amber-300/90 font-sans">{hud.zoneName}</span>
          </div>
        </div>

        {/* Center: Chai Fever Bar when active */}
        {hud.chaiFeverTimer > 0 && (
          <div className="hidden sm:flex flex-col items-center gap-1 pt-1">
            <span className="text-xs font-bold tracking-wider text-amber-300">
              CHAI FEVER · 2X SCORE
            </span>
            <div className="h-2 w-44 overflow-hidden rounded-sm bg-slate-900/90 border border-amber-400/40">
              <div
                className="h-full bg-amber-400 transition-transform duration-75 origin-left"
                style={{ transform: `scaleX(${chaiPct / 100})` }}
              />
            </div>
          </div>
        )}

        {/* Top-Right: Health, Dash Readiness & Controls */}
        <div className="flex items-center gap-3 sm:gap-5">
          {/* Lives & Shield */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1" aria-label={`Lives: ${hud.lives} of ${hud.maxLives}`}>
              {Array.from({ length: hud.maxLives }).map((_, idx) => {
                const alive = idx < hud.lives;
                return (
                  <Heart
                    key={idx}
                    className={`h-5 w-5 ${
                      alive
                        ? 'fill-rose-500 text-rose-400'
                        : 'fill-slate-800/70 text-slate-600'
                    }`}
                  />
                );
              })}
            </div>
            <span className="text-xs font-semibold text-slate-200 font-mono-num">
              {hud.lives}/{hud.maxLives}
            </span>
            {hud.hasShield && (
              <span className="flex items-center gap-1 text-xs font-semibold text-sky-300 ml-1">
                <Shield className="h-4 w-4 fill-sky-400/30 text-sky-300" />
                <span>Shield</span>
              </span>
            )}
          </div>

          {/* Dash Meter */}
          <div className="hidden sm:flex flex-col gap-1 w-28">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className={`flex items-center gap-1 ${dashReady ? 'text-sky-300' : 'text-slate-400'}`}>
                <Zap className="h-3.5 w-3.5" />
                <span>{dashReady ? 'Dash Ready' : 'Dash'}</span>
              </span>
              <span className="font-mono-num text-slate-300">{dashPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-900/90 border border-white/10">
              <div
                className={`h-full transition-transform duration-75 origin-left ${
                  dashReady ? 'bg-sky-400' : 'bg-slate-400'
                }`}
                style={{ transform: `scaleX(${dashPct / 100})` }}
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#111730]/90 border border-white/15 text-slate-200 hover:bg-[#1A2245] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause game"
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#111730]/90 border border-white/15 text-slate-200 hover:bg-[#1A2245] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Touch Controls (Mobile / Touch Viewports) */}
      <div className="pointer-events-auto flex md:hidden items-end justify-between pb-2">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onSlidePress();
          }}
          onPointerUp={() => onSlideRelease()}
          onPointerCancel={() => onSlideRelease()}
          onPointerLeave={() => onSlideRelease()}
          className="flex h-14 min-w-[84px] items-center justify-center rounded-xl bg-[#111730]/85 border border-white/20 px-4 text-sm font-bold text-slate-100 active:scale-95 transition-transform"
        >
          Slide
        </button>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onDashPress();
            }}
            className={`flex h-14 min-w-[78px] items-center justify-center rounded-xl border px-4 text-sm font-bold active:scale-95 transition-transform ${
              dashReady
                ? 'bg-sky-500/90 border-sky-300 text-slate-950'
                : 'bg-[#111730]/85 border-white/15 text-slate-400'
            }`}
          >
            Dash
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onJumpPress();
            }}
            onPointerUp={() => onJumpRelease()}
            onPointerCancel={() => onJumpRelease()}
            className="flex h-14 min-w-[88px] items-center justify-center rounded-xl bg-amber-500 border border-amber-300 px-5 text-sm font-bold text-slate-950 active:scale-95 transition-transform"
          >
            Jump
          </button>
        </div>
      </div>
    </div>
  );
}
