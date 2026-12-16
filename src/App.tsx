import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameOverModal } from './components/GameOverModal';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import { SoundEngine } from './game/audio';
import { SharuGameEngine } from './game/engine';
import {
  GameMode,
  GameState,
  HighScoreData,
  HudSnapshot,
  RunStats,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  bestScore: 0,
  distanceMeters: 0,
  bestDistanceMeters: 0,
  lives: 3,
  maxLives: 3,
  hasShield: false,
  combo: 1,
  dashCharge: 1,
  chaiFeverTimer: 0,
  chaiFeverDuration: 5.5,
  zoneName: 'Bazaar Twilight',
  speedMultiplier: 1,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SharuGameEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [mode, setMode] = useState<GameMode>('classic');
  const [muted, setMuted] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [highScores, setHighScores] = useState<HighScoreData>({
    bestScore: 0,
    bestDistanceMeters: 0,
  });
  const [runStats, setRunStats] = useState<RunStats | null>(null);

  // Initialize game engine once on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sound = new SoundEngine();
    soundRef.current = sound;
    setMuted(sound.isMuted());

    const engine = new SharuGameEngine(
      canvas,
      sound,
      (snapshot) => {
        setHud(snapshot);
      },
      (stats) => {
        setRunStats(stats);
        setHighScores(engine.getHighScores());
        setGameState('GAME_OVER');
      }
    );

    engineRef.current = engine;
    setHighScores(engine.getHighScores());
    engine.startLoop();

    const handleResize = () => {
      engine.resize();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setRunStats(null);
    engine.startGame(mode);
    setGameState('PLAYING');
  }, [mode]);

  const handlePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || engine.getState() !== 'PLAYING') return;
    engine.pauseGame();
    setGameState('PAUSED');
  }, []);

  const handleResume = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || engine.getState() !== 'PAUSED') return;
    engine.resumeGame();
    setGameState('PLAYING');
  }, []);

  const handleReturnToTitle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.returnToTitle();
    setHighScores(engine.getHighScores());
    setRunStats(null);
    setGameState('TITLE_MENU');
  }, []);

  const handleToggleMute = useCallback(() => {
    const sound = soundRef.current;
    if (!sound) return;
    setMuted(sound.toggleMute());
  }, []);

  const handleSelectMode = useCallback((nextMode: GameMode) => {
    setMode(nextMode);
    engineRef.current?.setMode(nextMode);
  }, []);

  // Global keyboard & blur listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      const current = engine.getState();

      if (e.code === 'KeyM' && !e.repeat) {
        handleToggleMute();
        return;
      }

      if (current === 'TITLE_MENU') {
        if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (current === 'GAME_OVER') {
        if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (current === 'PAUSED') {
        if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
          e.preventDefault();
          handleResume();
        }
        return;
      }

      if (current === 'PLAYING') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (!e.repeat) {
            e.preventDefault();
            handlePause();
          }
          return;
        }

        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          if (!e.repeat) {
            engine.onJumpPress();
          }
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          engine.onSlidePress();
        } else if (
          e.code === 'KeyD' ||
          e.code === 'ArrowRight' ||
          e.code === 'ShiftLeft' ||
          e.code === 'ShiftRight'
        ) {
          e.preventDefault();
          if (!e.repeat) {
            engine.onDashPress();
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        engine.onJumpRelease();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        engine.onSlideRelease();
      }
    };

    const onBlur = () => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.clearInputs();
      if (engine.getState() === 'PLAYING') {
        engine.pauseGame();
        setGameState('PAUSED');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handlePause, handleResume, handleStart, handleToggleMute]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#090D1F]">
      {/* Isolated Canvas Viewport */}
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          onTouchStart={(e) => {
            if (e.touches[0]) {
              engineRef.current?.handleTouchStart(
                e.touches[0].clientX,
                e.touches[0].clientY
              );
            }
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) {
              engineRef.current?.handleTouchMove(
                e.touches[0].clientX,
                e.touches[0].clientY
              );
            }
          }}
          onTouchEnd={() => {
            engineRef.current?.handleTouchEnd();
          }}
        />
      </div>

      {/* Title Screen */}
      {gameState === 'TITLE_MENU' && (
        <TitleOverlay
          highScores={highScores}
          mode={mode}
          muted={muted}
          onSelectMode={handleSelectMode}
          onStart={handleStart}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Active HUD */}
      {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
        <GameHud
          hud={hud}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onJumpPress={() => engineRef.current?.onJumpPress()}
          onJumpRelease={() => engineRef.current?.onJumpRelease()}
          onSlidePress={() => engineRef.current?.onSlidePress()}
          onSlideRelease={() => engineRef.current?.onSlideRelease()}
          onDashPress={() => engineRef.current?.onDashPress()}
        />
      )}

      {/* Pause Modal */}
      {gameState === 'PAUSED' && (
        <PauseModal
          score={hud.score}
          distanceMeters={hud.distanceMeters}
          onResume={handleResume}
          onRestart={handleStart}
          onTitleMenu={handleReturnToTitle}
        />
      )}

      {/* Game Over Modal */}
      {gameState === 'GAME_OVER' && runStats && (
        <GameOverModal
          stats={runStats}
          onPlayAgain={handleStart}
          onTitleMenu={handleReturnToTitle}
        />
      )}
    </main>
  );
}
