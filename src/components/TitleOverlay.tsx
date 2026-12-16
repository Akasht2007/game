import { useState } from 'react';
import { Play, Volume2, VolumeX } from 'lucide-react';
import { GameMode, HighScoreData } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  highScores: HighScoreData;
  mode: GameMode;
  muted: boolean;
  onSelectMode: (mode: GameMode) => void;
  onStart: () => void;
  onToggleMute: () => void;
}

const BACKDROP_URL = '/src/assets/images/sharu_dash_title_backdrop_1797415135367.jpg';

export function TitleOverlay({
  highScores,
  mode,
  muted,
  onSelectMode,
  onStart,
  onToggleMute,
}: TitleOverlayProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between overflow-hidden bg-[#090D1F]">
      {/* Key-Art Backdrop with CSS fallback */}
      {!imgFailed ? (
        <img
          src={BACKDROP_URL}
          alt="Sharu Bhai leaping across twilight city rooftops"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center sm:object-[72%_center]"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_75%_35%,rgba(245,158,11,0.28),transparent_50%),linear-gradient(135deg,#090D1F_0%,#1E1B4B_55%,#431D3A_100%)]"
        />
      )}

      {/* Calm negative-space scrim on left & bottom for guaranteed contrast */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#090D1F] via-[#090D1F]/88 via-45% to-[#090D1F]/25"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#090D1F]/90 via-transparent to-[#090D1F]/40 md:hidden"
      />

      {/* Top-Right Utility Controls */}
      <div className="relative z-10 flex items-center justify-end gap-3 p-5 sm:p-8">
        <PWAInstallButton />
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#111730]/85 border border-white/15 text-slate-200 hover:bg-[#1B2347] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer"
        >
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </div>

      {/* Main Hero Lockup over Calm Negative Space */}
      <div className="relative z-10 flex flex-1 items-center px-6 sm:px-14 lg:px-20 pb-10">
        <div className="flex max-w-xl flex-col items-start gap-5">
          {/* Bespoke Inline SVG Title Lockup */}
          <div className="w-full max-w-[460px]">
            <svg
              viewBox="0 0 460 156"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-auto drop-shadow-[0_8px_24px_rgba(0,0,0,0.65)]"
              role="img"
              aria-label="Sharu Bhai: Rooftop Dash"
            >
              <defs>
                <linearGradient id="sharuGold" x1="0" y1="24" x2="0" y2="108" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFBEB" />
                  <stop offset="48%" stopColor="#FBBF24" />
                  <stop offset="100%" stopColor="#EA580C" />
                </linearGradient>
              </defs>
              {/* Stylized Aviator Crest Accent */}
              <path
                d="M12 18 H68 L62 29 H44 L39 23 L34 29 H18 Z"
                fill="#F59E0B"
              />
              <path
                d="M78 23.5 H196"
                stroke="#F59E0B"
                strokeOpacity="0.45"
                strokeWidth="2"
              />
              <text
                x="10"
                y="98"
                fill="url(#sharuGold)"
                stroke="#090D1F"
                strokeWidth="2.5"
                paintOrder="stroke fill"
                fontFamily="'Big Shoulders Display', sans-serif"
                fontWeight="900"
                fontSize="84"
                letterSpacing="3"
              >
                SHARU BHAI
              </text>
              <text
                x="13"
                y="140"
                fill="#F1F5F9"
                fontFamily="'Big Shoulders Display', sans-serif"
                fontWeight="700"
                fontSize="36"
                letterSpacing="9"
              >
                ROOFTOP DASH
              </text>
            </svg>
          </div>

          <p className="max-w-md text-[15px] sm:text-base font-normal leading-relaxed text-slate-200/90 tracking-[0.01em]">
            Sprint across twilight rooftops, double-jump over street barricades, slide under hanging bazaar signs, and smash through hazards with Power Dash.
          </p>

          {/* Clean Unboxed Record Line (Zero Pills) */}
          {highScores.bestScore > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 text-sm font-medium text-amber-300 font-mono-num">
              <span>Best Score: {highScores.bestScore.toLocaleString()}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>Longest Run: {highScores.bestDistanceMeters}m</span>
            </div>
          )}

          {/* Mode Selector + Primary Start CTA */}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onStart}
              className="inline-flex h-12 items-center gap-2.5 rounded-lg bg-amber-500 px-7 text-base font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400 active:scale-[0.98] transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-5 w-5 fill-slate-950" />
              <span>Start Run</span>
            </button>

            <div
              role="group"
              aria-label="Speed mode"
              className="inline-flex h-12 items-center rounded-lg bg-[#111730] border border-white/15 p-1"
            >
              <button
                type="button"
                onClick={() => onSelectMode('classic')}
                className={`h-full rounded-md px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'classic'
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Classic
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('turbo')}
                className={`h-full rounded-md px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'turbo'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Turbo
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Single Flat Control-Hint Line */}
      <div className="relative z-10 px-6 sm:px-12 lg:px-16 pb-6">
        <p className="text-xs sm:text-sm font-medium text-slate-400 tracking-wide">
          Space / W Jump · S Slide · D Dash · Esc Pause
        </p>
      </div>
    </div>
  );
}
