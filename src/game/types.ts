export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type GameMode = 'classic' | 'turbo';

export type ObstacleKind =
  | 'barricade'
  | 'crate_stack'
  | 'overhead_sign'
  | 'drone'
  | 'rickshaw';

export type PowerupKind = 'reel' | 'chai' | 'shield';

export interface HudSnapshot {
  score: number;
  bestScore: number;
  distanceMeters: number;
  bestDistanceMeters: number;
  lives: number;
  maxLives: number;
  hasShield: boolean;
  combo: number;
  dashCharge: number; // 0 to 1
  chaiFeverTimer: number; // seconds remaining, 0 if inactive
  chaiFeverDuration: number;
  zoneName: string;
  speedMultiplier: number;
}

export interface RunStats {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  distanceMeters: number;
  reelsCollected: number;
  obstaclesSmashed: number;
  closeCalls: number;
  maxCombo: number;
  zoneReached: string;
  mode: GameMode;
}

export interface HighScoreData {
  bestScore: number;
  bestDistanceMeters: number;
}
