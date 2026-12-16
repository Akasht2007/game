import { SoundEngine } from './audio';
import {
  GameMode,
  GameState,
  HighScoreData,
  HudSnapshot,
  ObstacleKind,
  PowerupKind,
  RunStats,
} from './types';

const STORAGE_KEY = 'sharu_dash_records_v1';
const VIEW_HEIGHT = 640;
const GROUND_OFFSET = 112;
const GRAVITY = 2480;
const JUMP_VELOCITY = -885;
const DOUBLE_JUMP_VELOCITY = -790;
const COYOTE_TIME = 0.1;
const JUMP_BUFFER_TIME = 0.12;
const DASH_BUFFER_TIME = 0.1;
const DASH_DURATION = 0.28;
const DASH_COOLDOWN = 2.8;
const CHAI_FEVER_DURATION = 5.5;

interface Obstacle {
  active: boolean;
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
  speedMul: number;
  telegraphTimer: number; // >0 while warning before moving (rickshaw)
  bobPhase: number;
  passed: boolean;
  closeCallAwarded: boolean;
  hitFlash: number;
}

interface Collectible {
  active: boolean;
  kind: PowerupKind;
  x: number;
  y: number;
  radius: number;
  bobPhase: number;
  collected: boolean;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  shape: 'circle' | 'rect' | 'spark';
  rot: number;
  vrot: number;
}

interface FloatingCallout {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  twinklePhase: number;
  twinkleSpeed: number;
}

interface Building {
  x: number;
  w: number;
  h: number;
  layer: 0 | 1; // 0 = far, 1 = mid
  hasAntenna: boolean;
  hasDome: boolean;
  windowSeed: number;
}

interface Lantern {
  x: number;
  y: number;
  swayOffset: number;
}

interface Afterimage {
  active: boolean;
  x: number;
  y: number;
  sliding: boolean;
  alpha: number;
  color: string;
}

interface ZonePalette {
  name: string;
  skyTop: [number, number, number];
  skyBottom: [number, number, number];
  farBuilding: string;
  midBuilding: string;
  accent: string;
}

const ZONES: ZonePalette[] = [
  {
    name: 'Bazaar Twilight',
    skyTop: [10, 14, 38],
    skyBottom: [64, 33, 68],
    farBuilding: '#131838',
    midBuilding: '#1C224A',
    accent: '#F59E0B',
  },
  {
    name: 'Marine Drive',
    skyTop: [7, 19, 44],
    skyBottom: [24, 54, 86],
    farBuilding: '#0E1F3E',
    midBuilding: '#162D52',
    accent: '#38BDF8',
  },
  {
    name: 'Midnight Flyover',
    skyTop: [7, 10, 25],
    skyBottom: [31, 27, 72],
    farBuilding: '#10132E',
    midBuilding: '#181C40',
    accent: '#FBBF24',
  },
  {
    name: 'Golden Dawn',
    skyTop: [26, 20, 52],
    skyBottom: [112, 50, 44],
    farBuilding: '#231A3E',
    midBuilding: '#312147',
    accent: '#FB923C',
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rgbStr(c: [number, number, number]): string {
  return `rgb(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])})`;
}

export class SharuGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  public sound: SoundEngine;

  private rafId: number | null = null;
  private lastTimestamp = 0;

  private viewWidth = 1138;
  private viewHeight = VIEW_HEIGHT;
  private groundY = VIEW_HEIGHT - GROUND_OFFSET;

  private state: GameState = 'TITLE_MENU';
  private mode: GameMode = 'classic';

  private onHudUpdate: (hud: HudSnapshot) => void;
  private onGameOver: (stats: RunStats) => void;
  private lastHudPushTime = 0;

  // Player state
  private playerBaseX = 180;
  private playerX = 180;
  private playerY = 0;
  private playerVy = 0;
  private grounded = true;
  private jumpsUsed = 0;
  private sliding = false;
  private slideHoldMinTimer = 0;
  private squashX = 1;
  private squashY = 1;
  private runCycle = 0;
  private flipAngle = 0;
  private jacketWave = 0;

  // Player abilities & survivability
  private lives = 3;
  private maxLives = 3;
  private hasShield = false;
  private invulnTimer = 0;
  private hitFlashTimer = 0;
  private dashTimer = 0;
  private dashCharge = 1; // 0..1
  private chaiFeverTimer = 0;

  // Input state
  private jumpHeld = false;
  private slideHeld = false;
  private jumpBufferTimer = 0;
  private coyoteTimer = 0;
  private dashBufferTimer = 0;

  // World & progression
  private worldSpeed = 430;
  private distancePx = 0;
  private distanceMeters = 0;
  private score = 0;
  private combo = 1;
  private comboTimer = 0;
  private maxCombo = 1;
  private reelsCollected = 0;
  private obstaclesSmashed = 0;
  private closeCalls = 0;
  private highScores: HighScoreData = { bestScore: 0, bestDistanceMeters: 0 };

  // Feel & Juice
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private spawnCooldown = 0.9;
  private collectibleCooldown = 0.5;
  private patternCounter = 0;

  // Pools & Scenery
  private obstacles: Obstacle[] = [];
  private collectibles: Collectible[] = [];
  private particles: Particle[] = [];
  private callouts: FloatingCallout[] = [];
  private afterimages: Afterimage[] = [];
  private stars: Star[] = [];
  private buildings: Building[] = [];
  private lanterns: Lantern[] = [];
  private afterimageSpawnTimer = 0;
  private dustTimer = 0;

  // Touch swipe tracking
  private touchStartY = 0;
  private touchStartX = 0;
  private touchHandled = false;

  constructor(
    canvas: HTMLCanvasElement,
    sound: SoundEngine,
    onHudUpdate: (hud: HudSnapshot) => void,
    onGameOver: (stats: RunStats) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.sound = sound;
    this.onHudUpdate = onHudUpdate;
    this.onGameOver = onGameOver;

    this.loadHighScores();
    this.initPools();
    this.initScenery();
    this.resize();
    this.resetRunState();
  }

  private loadHighScores(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<HighScoreData>;
        this.highScores = {
          bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
          bestDistanceMeters:
            typeof parsed.bestDistanceMeters === 'number'
              ? parsed.bestDistanceMeters
              : 0,
        };
      }
    } catch {
      this.highScores = { bestScore: 0, bestDistanceMeters: 0 };
    }
  }

  private saveHighScores(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.highScores));
    } catch {
      // ignore storage errors
    }
  }

  public getHighScores(): HighScoreData {
    return { ...this.highScores };
  }

  private initPools(): void {
    this.obstacles = Array.from({ length: 16 }, () => ({
      active: false,
      kind: 'barricade',
      x: 0,
      y: 0,
      w: 44,
      h: 52,
      speedMul: 1,
      telegraphTimer: 0,
      bobPhase: 0,
      passed: false,
      closeCallAwarded: false,
      hitFlash: 0,
    }));

    this.collectibles = Array.from({ length: 36 }, () => ({
      active: false,
      kind: 'reel',
      x: 0,
      y: 0,
      radius: 14,
      bobPhase: 0,
      collected: false,
    }));

    this.particles = Array.from({ length: 180 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      life: 0,
      maxLife: 0.5,
      color: '#FBBF24',
      gravity: 600,
      shape: 'circle',
      rot: 0,
      vrot: 0,
    }));

    this.callouts = Array.from({ length: 24 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -55,
      text: '',
      color: '#FBBF24',
      life: 0,
      maxLife: 0.85,
    }));

    this.afterimages = Array.from({ length: 18 }, () => ({
      active: false,
      x: 0,
      y: 0,
      sliding: false,
      alpha: 0,
      color: '#F59E0B',
    }));
  }

  private initScenery(): void {
    this.stars = Array.from({ length: 58 }, () => ({
      x: Math.random() * 1800,
      y: 24 + Math.random() * (this.groundY - 190),
      r: 0.9 + Math.random() * 1.6,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 1.4 + Math.random() * 2.4,
    }));

    this.buildings = [];
    // Far layer
    let bx = -40;
    while (bx < 2200) {
      const w = 70 + Math.random() * 85;
      const h = 110 + Math.random() * 180;
      this.buildings.push({
        x: bx,
        w,
        h,
        layer: 0,
        hasAntenna: Math.random() > 0.65,
        hasDome: Math.random() > 0.82,
        windowSeed: Math.floor(Math.random() * 1000),
      });
      bx += w + 8 + Math.random() * 22;
    }

    // Mid layer
    bx = -40;
    while (bx < 2200) {
      const w = 85 + Math.random() * 95;
      const h = 70 + Math.random() * 125;
      this.buildings.push({
        x: bx,
        w,
        h,
        layer: 1,
        hasAntenna: Math.random() > 0.75,
        hasDome: Math.random() > 0.78,
        windowSeed: Math.floor(Math.random() * 1000),
      });
      bx += w + 14 + Math.random() * 35;
    }

    this.lanterns = Array.from({ length: 10 }, (_, idx) => ({
      x: idx * 210 + 60,
      y: this.groundY - 210 - (idx % 2) * 18,
      swayOffset: idx * 0.8,
    }));
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const cssW = Math.max(320, rect.width);
    const cssH = Math.max(240, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(cssW * dpr);
    this.canvas.height = Math.floor(cssH * dpr);

    this.viewHeight = VIEW_HEIGHT;
    this.viewWidth = (cssW / cssH) * VIEW_HEIGHT;
    this.groundY = VIEW_HEIGHT - GROUND_OFFSET;
    this.playerBaseX = clamp(this.viewWidth * 0.17, 105, 220);
    if (this.dashTimer <= 0) {
      this.playerX = this.playerBaseX;
    }
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt, now);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
  }

  public getMode(): GameMode {
    return this.mode;
  }

  public getState(): GameState {
    return this.state;
  }

  public startGame(mode?: GameMode): void {
    if (mode) this.mode = mode;
    this.sound.unlock();
    this.sound.playStart();
    this.resetRunState();
    this.state = 'PLAYING';
    this.pushHudSnapshot(true);
  }

  public pauseGame(): void {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.clearInputs();
  }

  public resumeGame(): void {
    if (this.state !== 'PAUSED') return;
    this.sound.unlock();
    this.state = 'PLAYING';
    this.lastTimestamp = performance.now();
  }

  public returnToTitle(): void {
    this.clearInputs();
    this.resetRunState();
    this.state = 'TITLE_MENU';
  }

  public clearInputs(): void {
    this.jumpHeld = false;
    this.slideHeld = false;
    this.jumpBufferTimer = 0;
    this.dashBufferTimer = 0;
  }

  private resetRunState(): void {
    this.playerX = this.playerBaseX;
    this.playerY = this.groundY;
    this.playerVy = 0;
    this.grounded = true;
    this.jumpsUsed = 0;
    this.sliding = false;
    this.slideHoldMinTimer = 0;
    this.squashX = 1;
    this.squashY = 1;
    this.flipAngle = 0;

    this.lives = this.mode === 'turbo' ? 2 : 3;
    this.maxLives = this.lives;
    this.hasShield = false;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.dashTimer = 0;
    this.dashCharge = 1;
    this.chaiFeverTimer = 0;

    this.worldSpeed = this.mode === 'turbo' ? 540 : 430;
    this.distancePx = 0;
    this.distanceMeters = 0;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.maxCombo = 1;
    this.reelsCollected = 0;
    this.obstaclesSmashed = 0;
    this.closeCalls = 0;

    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.spawnCooldown = 1.0;
    this.collectibleCooldown = 0.35;
    this.patternCounter = 0;

    for (const o of this.obstacles) o.active = false;
    for (const c of this.collectibles) c.active = false;
    for (const p of this.particles) p.active = false;
    for (const t of this.callouts) t.active = false;
    for (const a of this.afterimages) a.active = false;

    this.clearInputs();
  }

  // --- Input Actions ---
  public onJumpPress(): void {
    if (this.state !== 'PLAYING') return;
    this.sound.unlock();
    this.jumpHeld = true;
    this.jumpBufferTimer = JUMP_BUFFER_TIME;
  }

  public onJumpRelease(): void {
    this.jumpHeld = false;
    if (this.state === 'PLAYING' && this.playerVy < -240) {
      this.playerVy *= 0.56;
    }
  }

  public onSlidePress(): void {
    if (this.state !== 'PLAYING') return;
    this.sound.unlock();
    if (!this.slideHeld) {
      this.sound.playSlide();
    }
    this.slideHeld = true;
    this.slideHoldMinTimer = 0.22;
    if (!this.grounded && this.playerVy < 920) {
      this.playerVy = 980;
    }
  }

  public onSlideRelease(): void {
    this.slideHeld = false;
  }

  public onDashPress(): void {
    if (this.state !== 'PLAYING') return;
    this.sound.unlock();
    this.dashBufferTimer = DASH_BUFFER_TIME;
  }

  // Touch helpers directly on canvas
  public handleTouchStart(clientX: number, clientY: number): void {
    if (this.state !== 'PLAYING') return;
    this.touchStartX = clientX;
    this.touchStartY = clientY;
    this.touchHandled = false;
  }

  public handleTouchMove(clientX: number, clientY: number): void {
    if (this.state !== 'PLAYING' || this.touchHandled) return;
    const dx = clientX - this.touchStartX;
    const dy = clientY - this.touchStartY;
    if (dy > 34) {
      this.touchHandled = true;
      this.onSlidePress();
    } else if (dx > 42) {
      this.touchHandled = true;
      this.onDashPress();
    } else if (dy < -28) {
      this.touchHandled = true;
      this.onJumpPress();
    }
  }

  public handleTouchEnd(): void {
    if (this.state !== 'PLAYING') return;
    if (!this.touchHandled) {
      this.onJumpPress();
      window.setTimeout(() => this.onJumpRelease(), 110);
    } else {
      this.onSlideRelease();
      this.onJumpRelease();
    }
  }

  // --- Core Simulation Update ---
  private update(dt: number, nowMs: number): void {
    // Animate ambient sky & hero run on Title Menu too
    if (this.state === 'TITLE_MENU') {
      this.jacketWave += dt * 7;
      this.runCycle += dt * 11;
      this.scrollScenery(210 * dt, dt);
      return;
    }

    if (this.state !== 'PLAYING') {
      return;
    }

    // Camera shake decays even during hitstop
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }

    // Hitstop freezes simulation briefly for heavy crunch feel
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateParticles(dt * 0.35);
      return;
    }

    // Speed progression
    const baseSpeed = this.mode === 'turbo' ? 540 : 430;
    const maxSpeed = this.mode === 'turbo' ? 1020 : 880;
    const targetSpeed = Math.min(
      maxSpeed,
      baseSpeed + this.distanceMeters * (this.mode === 'turbo' ? 0.34 : 0.28)
    );
    const chaiBoost = this.chaiFeverTimer > 0 ? 1.24 : 1;
    const dashBoost = this.dashTimer > 0 ? 1.55 : 1;
    this.worldSpeed = lerp(this.worldSpeed, targetSpeed, dt * 1.5);
    const effectiveSpeed = this.worldSpeed * chaiBoost * dashBoost;

    // Distance & score accumulation
    const moveDx = effectiveSpeed * dt;
    this.distancePx += moveDx;
    this.distanceMeters = Math.floor(this.distancePx / 34);
    const scoreGain =
      (moveDx / 34) *
      2.2 *
      this.combo *
      (this.chaiFeverTimer > 0 ? 2 : 1);
    this.score += scoreGain;

    // Timers
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.chaiFeverTimer > 0) {
      this.chaiFeverTimer = Math.max(0, this.chaiFeverTimer - dt);
    }
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    // Dash recharge
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.playerX = lerp(this.playerX, this.playerBaseX + 76, dt * 16);
      this.afterimageSpawnTimer -= dt;
      if (this.afterimageSpawnTimer <= 0) {
        this.afterimageSpawnTimer = 0.035;
        this.spawnAfterimage('#38BDF8');
      }
    } else {
      this.playerX = lerp(this.playerX, this.playerBaseX, dt * 8);
      if (this.dashCharge < 1) {
        this.dashCharge = Math.min(1, this.dashCharge + dt / DASH_COOLDOWN);
      }
    }

    // Chai fever afterimages
    if (this.chaiFeverTimer > 0 && this.dashTimer <= 0) {
      this.afterimageSpawnTimer -= dt;
      if (this.afterimageSpawnTimer <= 0) {
        this.afterimageSpawnTimer = 0.055;
        this.spawnAfterimage('#F59E0B');
      }
    }

    // Buffered Dash execution
    if (this.dashBufferTimer > 0) {
      this.dashBufferTimer = Math.max(0, this.dashBufferTimer - dt);
      if (this.dashCharge >= 1 && this.dashTimer <= 0) {
        this.dashBufferTimer = 0;
        this.dashCharge = 0;
        this.dashTimer = DASH_DURATION;
        this.playerVy = Math.min(this.playerVy, 0) * 0.25;
        this.squashX = 1.32;
        this.squashY = 0.76;
        this.sound.playDash();
        this.triggerShake(0.14, 5);
        this.emitBurst(this.playerX, this.playerY - 36, 14, '#38BDF8', 240);
      }
    }

    // Coyote time & jump buffer
    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.coyoteTimer > 0) {
        // Primary jump
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.jumpsUsed = 1;
        this.sliding = false;
        this.playerVy = JUMP_VELOCITY;
        this.squashX = 0.78;
        this.squashY = 1.28;
        this.sound.playJump(false);
        this.emitDust(this.playerX, this.groundY, 8);
      } else if (this.jumpsUsed < 2) {
        // Double jump stunt flip!
        this.jumpBufferTimer = 0;
        this.jumpsUsed = 2;
        this.sliding = false;
        this.playerVy = DOUBLE_JUMP_VELOCITY;
        this.flipAngle = 0.01; // trigger 2pi flip
        this.squashX = 0.82;
        this.squashY = 1.22;
        this.sound.playJump(true);
        this.emitBurst(this.playerX, this.playerY - 24, 10, '#FBBF24', 170);
      }
    }

    // Slide state
    if (this.slideHoldMinTimer > 0) {
      this.slideHoldMinTimer = Math.max(0, this.slideHoldMinTimer - dt);
    }
    const wantsSlide = this.slideHeld || this.slideHoldMinTimer > 0;
    if (this.grounded && wantsSlide) {
      if (!this.sliding) {
        this.squashX = 1.25;
        this.squashY = 0.72;
      }
      this.sliding = true;
    } else if (!wantsSlide) {
      this.sliding = false;
    }

    // Player vertical physics
    if (!this.grounded) {
      const gravityScale = this.dashTimer > 0 ? 0.15 : 1;
      this.playerVy += GRAVITY * gravityScale * dt;
      this.playerY += this.playerVy * dt;

      if (this.flipAngle > 0) {
        this.flipAngle += dt * 13.5;
        if (this.flipAngle >= Math.PI * 2) {
          this.flipAngle = 0;
        }
      }

      if (this.playerY >= this.groundY) {
        this.playerY = this.groundY;
        const impact = Math.min(1, Math.abs(this.playerVy) / 950);
        this.playerVy = 0;
        this.grounded = true;
        this.jumpsUsed = 0;
        this.flipAngle = 0;
        this.squashX = 1 + 0.26 * impact;
        this.squashY = 1 - 0.24 * impact;
        this.emitDust(this.playerX, this.groundY, 6 + Math.floor(impact * 5));
      }
    } else {
      // Footstep dust
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = this.sliding ? 0.05 : 0.11;
        this.emitDust(this.playerX - 14, this.groundY, 1);
      }
    }

    // Recover squash & stretch smoothly
    this.squashX = lerp(this.squashX, 1, dt * 14);
    this.squashY = lerp(this.squashY, 1, dt * 14);
    this.runCycle += dt * (effectiveSpeed / 36);
    this.jacketWave += dt * (effectiveSpeed / 52);

    // Scenery & Spawners
    this.scrollScenery(moveDx, dt);
    this.updateSpawner(dt, effectiveSpeed);
    this.updateObstacles(dt, effectiveSpeed);
    this.updateCollectibles(dt, effectiveSpeed);
    this.updateParticles(dt);
    this.updateCallouts(dt);
    this.updateAfterimages(dt);

    // Push throttled HUD snapshot (~15Hz)
    if (nowMs - this.lastHudPushTime > 66) {
      this.pushHudSnapshot(false);
      this.lastHudPushTime = nowMs;
    }
  }

  private scrollScenery(moveDx: number, dt: number): void {
    for (const s of this.stars) {
      s.x -= moveDx * 0.03;
      s.twinklePhase += s.twinkleSpeed * dt;
      if (s.x < -10) s.x += Math.max(this.viewWidth + 40, 1800);
    }

    for (const b of this.buildings) {
      const parallax = b.layer === 0 ? 0.14 : 0.32;
      b.x -= moveDx * parallax;
      if (b.x + b.w < -60) {
        let maxRight = this.viewWidth;
        for (const other of this.buildings) {
          if (other.layer === b.layer && other.x + other.w > maxRight) {
            maxRight = other.x + other.w;
          }
        }
        b.x = maxRight + 10 + Math.random() * 28;
      }
    }

    for (const l of this.lanterns) {
      l.x -= moveDx * 0.65;
      l.swayOffset += dt * 2.5;
      if (l.x < -60) {
        l.x += 210 * this.lanterns.length;
      }
    }
  }

  private updateSpawner(dt: number, effectiveSpeed: number): void {
    this.spawnCooldown -= dt;
    if (this.spawnCooldown <= 0) {
      this.spawnHazardPattern(effectiveSpeed);
      const difficulty = clamp(this.distanceMeters / 1600, 0, 1);
      const minGapTime = lerp(1.12, 0.68, difficulty);
      const maxGapTime = lerp(1.62, 1.05, difficulty);
      this.spawnCooldown =
        minGapTime + Math.random() * (maxGapTime - minGapTime);
    }

    this.collectibleCooldown -= dt;
    if (this.collectibleCooldown <= 0) {
      this.spawnAmbientCollectibles();
      this.collectibleCooldown = 1.4 + Math.random() * 1.1;
    }
  }

  private spawnHazardPattern(effectiveSpeed: number): void {
    this.patternCounter++;
    const difficulty = clamp(this.distanceMeters / 1200, 0, 1);
    const spawnX = this.viewWidth + 90;

    // Pick hazard based on progression
    const roll = Math.random();
    let kind: ObstacleKind = 'barricade';
    if (this.distanceMeters > 260 && roll > 0.78) {
      kind = 'rickshaw';
    } else if (this.distanceMeters > 120 && roll > 0.56) {
      kind = 'drone';
    } else if (roll > 0.36) {
      kind = 'overhead_sign';
    } else if (roll > 0.16 && difficulty > 0.12) {
      kind = 'crate_stack';
    }

    const obs = this.obstacles.find((o) => !o.active);
    if (!obs) return;

    obs.active = true;
    obs.kind = kind;
    obs.passed = false;
    obs.closeCallAwarded = false;
    obs.hitFlash = 0;
    obs.bobPhase = Math.random() * Math.PI * 2;
    obs.telegraphTimer = 0;
    obs.speedMul = 1;

    if (kind === 'barricade') {
      obs.w = 46;
      obs.h = 54;
      obs.x = spawnX;
      obs.y = this.groundY - obs.h;
      this.spawnReelArc(spawnX + obs.w * 0.5, this.groundY - 118, 3);
    } else if (kind === 'crate_stack') {
      obs.w = 54;
      obs.h = 84;
      obs.x = spawnX;
      obs.y = this.groundY - obs.h;
      this.spawnReelArc(spawnX + obs.w * 0.5, this.groundY - 148, 3);
    } else if (kind === 'overhead_sign') {
      obs.w = 88;
      obs.h = 54;
      obs.x = spawnX;
      // Bottom of sign sits at groundY - 54, so standing hero (76px) hits, sliding hero (36px) clears!
      obs.y = this.groundY - 108;
      this.spawnReelLine(spawnX + 10, this.groundY - 26, 3);
    } else if (kind === 'drone') {
      obs.w = 56;
      obs.h = 38;
      obs.x = spawnX;
      obs.y = this.groundY - 96;
      obs.speedMul = 1.14;
      this.spawnReelLine(spawnX, this.groundY - 26, 3);
    } else if (kind === 'rickshaw') {
      obs.w = 92;
      obs.h = 62;
      obs.x = this.viewWidth + 40;
      obs.y = this.groundY - obs.h;
      obs.speedMul = 1.48;
      obs.telegraphTimer = clamp(0.68 - difficulty * 0.12, 0.48, 0.68);
      this.sound.playTelegraph();
    }

    // Occasional powerup spawn every few patterns
    if (this.patternCounter % 5 === 0) {
      const powerKind: PowerupKind =
        this.patternCounter % 10 === 0 ? 'chai' : 'shield';
      this.spawnSingleCollectible(
        spawnX + Math.min(260, effectiveSpeed * 0.42),
        this.groundY - 135,
        powerKind
      );
    }
  }

  private spawnReelArc(centerX: number, peakY: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * 44;
      const arcDrop = Math.abs(i - (count - 1) / 2) * 16;
      this.spawnSingleCollectible(centerX + offset, peakY + arcDrop, 'reel');
    }
  }

  private spawnReelLine(startX: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.spawnSingleCollectible(startX + i * 42, y, 'reel');
    }
  }

  private spawnAmbientCollectibles(): void {
    const startX = this.viewWidth + 70;
    // Check not overlapping active obstacle near startX
    for (const o of this.obstacles) {
      if (o.active && Math.abs(o.x - startX) < 150) return;
    }
    const high = Math.random() > 0.5;
    this.spawnReelLine(startX, high ? this.groundY - 115 : this.groundY - 28, 4);
  }

  private spawnSingleCollectible(x: number, y: number, kind: PowerupKind): void {
    const c = this.collectibles.find((item) => !item.active);
    if (!c) return;
    c.active = true;
    c.kind = kind;
    c.x = x;
    c.y = y;
    c.radius = kind === 'reel' ? 14 : 18;
    c.bobPhase = Math.random() * Math.PI * 2;
    c.collected = false;
  }

  private getPlayerHitbox(): { x: number; y: number; w: number; h: number } {
    const h = this.sliding ? 36 : 74;
    const w = this.sliding ? 46 : 34;
    return {
      x: this.playerX - w * 0.5,
      y: this.playerY - h,
      w,
      h,
    };
  }

  private updateObstacles(dt: number, effectiveSpeed: number): void {
    const pBox = this.getPlayerHitbox();
    // Forgiving hitbox shrink by 5px
    const px1 = pBox.x + 5;
    const py1 = pBox.y + 5;
    const px2 = pBox.x + pBox.w - 5;
    const py2 = pBox.y + pBox.h - 5;

    for (const o of this.obstacles) {
      if (!o.active) continue;

      if (o.telegraphTimer > 0) {
        o.telegraphTimer = Math.max(0, o.telegraphTimer - dt);
        o.x = this.viewWidth + 24;
        continue;
      }

      o.x -= effectiveSpeed * o.speedMul * dt;
      o.bobPhase += dt * 4.5;
      if (o.hitFlash > 0) o.hitFlash = Math.max(0, o.hitFlash - dt);

      const oy =
        o.kind === 'drone' ? o.y + Math.sin(o.bobPhase) * 8 : o.y;

      const ox1 = o.x + 4;
      const oy1 = oy + 4;
      const ox2 = o.x + o.w - 4;
      const oy2 = oy + o.h - 4;

      const overlaps =
        px1 < ox2 && px2 > ox1 && py1 < oy2 && py2 > oy1;

      if (overlaps) {
        if (this.dashTimer > 0 || this.chaiFeverTimer > 0) {
          // Smash the obstacle!
          this.smashObstacle(o, oy);
          continue;
        } else if (this.invulnTimer <= 0) {
          this.handlePlayerHit(o, oy);
          continue;
        }
      }

      // Check close-call near-miss bonus once passed
      if (!o.passed && o.x + o.w < pBox.x) {
        o.passed = true;
        if (!o.closeCallAwarded) {
          const verticalDist =
            Math.max(0, oy1 - py2, py1 - oy2);
          if (verticalDist < 26) {
            o.closeCallAwarded = true;
            this.closeCalls++;
            this.bumpCombo();
            const bonus = 40 * this.combo;
            this.score += bonus;
            this.sound.playCloseCall();
            this.spawnCallout(
              this.playerX,
              this.playerY - 88,
              `CLOSE CALL +${bonus}`,
              '#38BDF8'
            );
            this.emitBurst(this.playerX, this.playerY - 38, 6, '#38BDF8', 130);
          }
        }
      }

      if (o.x + o.w < -120) {
        o.active = false;
      }
    }
  }

  private smashObstacle(o: Obstacle, oy: number): void {
    o.active = false;
    this.obstaclesSmashed++;
    this.bumpCombo();
    const bonus = 150 * this.combo;
    this.score += bonus;
    this.dashCharge = Math.min(1, this.dashCharge + 0.25);

    this.sound.playSmash();
    this.hitstopTimer = 0.048;
    this.triggerShake(0.2, 9);
    this.emitBurst(o.x + o.w * 0.5, oy + o.h * 0.5, 22, '#F59E0B', 320, 'rect');
    this.emitBurst(o.x + o.w * 0.5, oy + o.h * 0.5, 10, '#FDE68A', 260, 'spark');
    this.spawnCallout(
      o.x + o.w * 0.5,
      oy,
      `SMASH +${bonus}`,
      '#FBBF24'
    );
    this.pushHudSnapshot(true);
  }

  private handlePlayerHit(o: Obstacle, oy: number): void {
    o.active = false;
    this.hitstopTimer = 0.065;
    this.hitFlashTimer = 0.16;
    this.triggerShake(0.28, 12);

    if (this.hasShield) {
      this.hasShield = false;
      this.invulnTimer = 1.3;
      this.sound.playHit(true);
      this.emitBurst(this.playerX, this.playerY - 40, 22, '#38BDF8', 290);
      this.spawnCallout(
        this.playerX,
        this.playerY - 90,
        'SHIELD SAVED!',
        '#38BDF8'
      );
      this.pushHudSnapshot(true);
      return;
    }

    this.lives--;
    this.combo = 1;
    this.comboTimer = 0;
    this.invulnTimer = 1.5;
    this.sound.playHit(false);
    this.emitBurst(o.x + o.w * 0.5, oy + o.h * 0.5, 18, '#EF4444', 270);
    this.pushHudSnapshot(true);

    if (this.lives <= 0) {
      this.finishRun();
    }
  }

  private finishRun(): void {
    this.state = 'GAME_OVER';
    this.clearInputs();
    this.sound.playGameOver();

    const finalScore = Math.floor(this.score);
    const isNewBest = finalScore > this.highScores.bestScore;
    if (isNewBest) {
      this.highScores.bestScore = finalScore;
    }
    if (this.distanceMeters > this.highScores.bestDistanceMeters) {
      this.highScores.bestDistanceMeters = this.distanceMeters;
    }
    this.saveHighScores();
    this.pushHudSnapshot(true);

    this.onGameOver({
      score: finalScore,
      bestScore: this.highScores.bestScore,
      isNewBest,
      distanceMeters: this.distanceMeters,
      reelsCollected: this.reelsCollected,
      obstaclesSmashed: this.obstaclesSmashed,
      closeCalls: this.closeCalls,
      maxCombo: this.maxCombo,
      zoneReached: this.getCurrentZoneName(),
      mode: this.mode,
    });
  }

  private updateCollectibles(dt: number, effectiveSpeed: number): void {
    const pBox = this.getPlayerHitbox();
    const pcx = pBox.x + pBox.w * 0.5;
    const pcy = pBox.y + pBox.h * 0.5;
    const magnetActive = this.chaiFeverTimer > 0;

    for (const c of this.collectibles) {
      if (!c.active) continue;
      c.x -= effectiveSpeed * dt;
      c.bobPhase += dt * 5;

      // Magnetize reels during Chai Fever
      if (magnetActive && c.kind === 'reel') {
        const dx = pcx - c.x;
        const dy = pcy - c.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 260 && dist > 1) {
          c.x += (dx / dist) * 650 * dt;
          c.y += (dy / dist) * 650 * dt;
        }
      }

      const cy = c.y + Math.sin(c.bobPhase) * 5;
      const dist = Math.hypot(pcx - c.x, pcy - cy);
      if (dist < c.radius + 26) {
        c.active = false;
        if (c.kind === 'reel') {
          this.reelsCollected++;
          this.bumpCombo();
          const pts = 25 * this.combo * (this.chaiFeverTimer > 0 ? 2 : 1);
          this.score += pts;
          this.dashCharge = Math.min(1, this.dashCharge + 0.08);
          this.sound.playCoin(this.combo);
          this.emitBurst(c.x, cy, 8, '#FBBF24', 160);
          this.spawnCallout(c.x, cy - 12, `+${pts}`, '#FDE68A');
        } else if (c.kind === 'chai') {
          this.chaiFeverTimer = CHAI_FEVER_DURATION;
          this.sound.playPowerup('chai');
          this.triggerShake(0.16, 6);
          this.emitBurst(c.x, cy, 20, '#F59E0B', 260, 'spark');
          this.spawnCallout(c.x, cy - 18, 'CHAI FEVER!', '#F59E0B');
          this.pushHudSnapshot(true);
        } else if (c.kind === 'shield') {
          this.hasShield = true;
          this.sound.playPowerup('shield');
          this.emitBurst(c.x, cy, 16, '#38BDF8', 220);
          this.spawnCallout(c.x, cy - 18, 'STUNT SHIELD', '#38BDF8');
          this.pushHudSnapshot(true);
        }
        continue;
      }

      if (c.x < -50) {
        c.active = false;
      }
    }
  }

  private bumpCombo(): void {
    this.combo = Math.min(8, this.combo + 1);
    this.comboTimer = 3.2;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }
  }

  private triggerShake(duration: number, intensity: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private emitDust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles.find((pt) => !pt.active);
      if (!p) return;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 18;
      p.y = y - 2 - Math.random() * 6;
      p.vx = -80 - Math.random() * 140;
      p.vy = -25 - Math.random() * 75;
      p.size = 3 + Math.random() * 4;
      p.maxLife = 0.25 + Math.random() * 0.2;
      p.life = p.maxLife;
      p.color = '#CBD5E1';
      p.gravity = 120;
      p.shape = 'circle';
      p.rot = 0;
      p.vrot = 0;
    }
  }

  private emitBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    shape: Particle['shape'] = 'circle'
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles.find((pt) => !pt.active);
      if (!p) return;
      const angle = Math.random() * Math.PI * 2;
      const mag = speed * (0.35 + Math.random() * 0.75);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * mag;
      p.vy = Math.sin(angle) * mag - 40;
      p.size = shape === 'rect' ? 5 + Math.random() * 6 : 3 + Math.random() * 4;
      p.maxLife = 0.35 + Math.random() * 0.3;
      p.life = p.maxLife;
      p.color = color;
      p.gravity = 640;
      p.shape = shape;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 14;
    }
  }

  private spawnCallout(
    x: number,
    y: number,
    text: string,
    color: string
  ): void {
    const t = this.callouts.find((c) => !c.active);
    if (!t) return;
    t.active = true;
    t.x = x;
    t.y = y;
    t.vy = -58;
    t.text = text;
    t.color = color;
    t.maxLife = 0.78;
    t.life = t.maxLife;
  }

  private spawnAfterimage(color: string): void {
    const a = this.afterimages.find((item) => !item.active);
    if (!a) return;
    a.active = true;
    a.x = this.playerX;
    a.y = this.playerY;
    a.sliding = this.sliding;
    a.alpha = 0.5;
    a.color = color;
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }
  }

  private updateCallouts(dt: number): void {
    for (const t of this.callouts) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        continue;
      }
      t.y += t.vy * dt;
    }
  }

  private updateAfterimages(dt: number): void {
    for (const a of this.afterimages) {
      if (!a.active) continue;
      a.alpha -= dt * 2.4;
      a.x -= this.worldSpeed * 0.25 * dt;
      if (a.alpha <= 0) a.active = false;
    }
  }

  private getCurrentZoneIndex(): number {
    if (this.distanceMeters < 350) return 0;
    if (this.distanceMeters < 750) return 1;
    if (this.distanceMeters < 1200) return 2;
    return 3;
  }

  private getCurrentZoneName(): string {
    return ZONES[this.getCurrentZoneIndex()].name;
  }

  private pushHudSnapshot(force: boolean): void {
    if (!force && this.state !== 'PLAYING') return;
    this.onHudUpdate({
      score: Math.floor(this.score),
      bestScore: Math.max(this.highScores.bestScore, Math.floor(this.score)),
      distanceMeters: this.distanceMeters,
      bestDistanceMeters: Math.max(
        this.highScores.bestDistanceMeters,
        this.distanceMeters
      ),
      lives: this.lives,
      maxLives: this.maxLives,
      hasShield: this.hasShield,
      combo: this.combo,
      dashCharge: this.dashCharge,
      chaiFeverTimer: this.chaiFeverTimer,
      chaiFeverDuration: CHAI_FEVER_DURATION,
      zoneName: this.getCurrentZoneName(),
      speedMultiplier: Number((this.worldSpeed / 430).toFixed(1)),
    });
  }

  // --- Rendering ---
  private render(): void {
    const ctx = this.ctx;
    const scale = this.canvas.height / this.viewHeight;

    ctx.save();
    ctx.scale(scale, scale);

    // Camera Shake offset
    if (this.shakeTimer > 0) {
      const mag = this.shakeIntensity * (this.shakeTimer / 0.28);
      const sx = (Math.random() - 0.5) * mag * 2;
      const sy = (Math.random() - 0.5) * mag * 2;
      ctx.translate(sx, sy);
    }

    this.renderSkyAndMoon(ctx);
    this.renderCitySkyline(ctx);
    this.renderLanterns(ctx);
    this.renderRooftopTrack(ctx);
    this.renderCollectibles(ctx);
    this.renderObstacles(ctx);
    this.renderAfterimages(ctx);
    this.renderHero(ctx);
    this.renderParticles(ctx);
    this.renderCallouts(ctx);

    // Full-screen damage / fever tint flash
    if (this.hitFlashTimer > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${this.hitFlashTimer * 1.4})`;
      ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);
    } else if (this.chaiFeverTimer > 0) {
      const pulse = 0.05 + Math.sin(performance.now() * 0.012) * 0.03;
      ctx.fillStyle = `rgba(245, 158, 11, ${pulse})`;
      ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);
    }

    ctx.restore();
  }

  private renderSkyAndMoon(ctx: CanvasRenderingContext2D): void {
    const zoneIdx = this.getCurrentZoneIndex();
    const z = ZONES[zoneIdx];
    const grad = ctx.createLinearGradient(0, 0, 0, this.groundY);
    grad.addColorStop(0, rgbStr(z.skyTop));
    grad.addColorStop(1, rgbStr(z.skyBottom));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    // Stars
    for (const s of this.stars) {
      if (s.x > this.viewWidth + 10) continue;
      const alpha = 0.35 + Math.sin(s.twinklePhase) * 0.35;
      ctx.fillStyle = `rgba(248, 250, 252, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm Crescent / Full Halo Moon
    const moonX = this.viewWidth * 0.78;
    const moonY = 104;
    const halo = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 95);
    halo.addColorStop(0, 'rgba(253, 230, 138, 0.25)');
    halo.addColorStop(1, 'rgba(253, 230, 138, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 95, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderCitySkyline(ctx: CanvasRenderingContext2D): void {
    const zone = ZONES[this.getCurrentZoneIndex()];

    for (const layer of [0, 1] as const) {
      ctx.fillStyle = layer === 0 ? zone.farBuilding : zone.midBuilding;
      for (const b of this.buildings) {
        if (b.layer !== layer) continue;
        if (b.x > this.viewWidth + 20 || b.x + b.w < -20) continue;
        const by = this.groundY - b.h;
        ctx.fillRect(b.x, by, b.w, b.h);

        if (b.hasDome) {
          ctx.beginPath();
          ctx.arc(b.x + b.w * 0.5, by, b.w * 0.28, Math.PI, 0);
          ctx.fill();
        }
        if (b.hasAntenna) {
          ctx.fillRect(b.x + b.w * 0.5 - 1.5, by - 26, 3, 26);
        }

        // Lit warm apartment windows on mid layer
        if (layer === 1) {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
          const cols = Math.max(2, Math.floor((b.w - 16) / 18));
          const rows = Math.max(2, Math.floor((b.h - 24) / 22));
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              if (((b.windowSeed + r * 7 + c * 13) % 5) < 2) {
                ctx.fillRect(b.x + 10 + c * 18, by + 14 + r * 22, 8, 11);
              }
            }
          }
          ctx.fillStyle = zone.midBuilding;
        }
      }
    }
  }

  private renderLanterns(ctx: CanvasRenderingContext2D): void {
    // Festive overhead wire + glowing bazaar lanterns
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, this.groundY - 224);
    ctx.lineTo(this.viewWidth, this.groundY - 224);
    ctx.stroke();

    for (const l of this.lanterns) {
      if (l.x < -40 || l.x > this.viewWidth + 40) continue;
      const sway = Math.sin(l.swayOffset) * 3;
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(l.x, this.groundY - 224);
      ctx.lineTo(l.x + sway, l.y);
      ctx.stroke();

      // Glow
      const g = ctx.createRadialGradient(l.x + sway, l.y + 8, 2, l.x + sway, l.y + 8, 26);
      g.addColorStop(0, 'rgba(245, 158, 11, 0.55)');
      g.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(l.x + sway, l.y + 8, 26, 0, Math.PI * 2);
      ctx.fill();

      // Lantern body
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.ellipse(l.x + sway, l.y + 8, 7, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.ellipse(l.x + sway, l.y + 8, 3, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private renderRooftopTrack(ctx: CanvasRenderingContext2D): void {
    // Main rooftop surface
    ctx.fillStyle = '#1E243B';
    ctx.fillRect(0, this.groundY, this.viewWidth, this.viewHeight - this.groundY);

    // Top terracotta / amber ledge trim
    ctx.fillStyle = '#D97706';
    ctx.fillRect(0, this.groundY, this.viewWidth, 6);
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(0, this.groundY, this.viewWidth, 2);

    // Scrolling rooftop parapet tiles
    const tileStep = 72;
    const offset = this.distancePx % tileStep;
    ctx.fillStyle = '#2A314F';
    for (let x = -offset; x < this.viewWidth + tileStep; x += tileStep) {
      ctx.fillRect(x, this.groundY + 14, 42, 8);
      ctx.fillStyle = '#15192B';
      ctx.fillRect(x + 12, this.groundY + 34, 4, this.viewHeight - this.groundY);
      ctx.fillStyle = '#2A314F';
    }
  }

  private renderCollectibles(ctx: CanvasRenderingContext2D): void {
    for (const c of this.collectibles) {
      if (!c.active) continue;
      const cy = c.y + Math.sin(c.bobPhase) * 5;

      if (c.kind === 'reel') {
        // Golden Film Reel / Coin
        ctx.save();
        ctx.translate(c.x, cy);
        const pulse = 0.92 + Math.sin(c.bobPhase * 1.3) * 0.08;
        ctx.scale(pulse, 1);

        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(0, 0, c.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#FEF3C7';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, c.radius - 3, 0, Math.PI * 2);
        ctx.stroke();

        // Film sprocket holes
        ctx.fillStyle = '#78350F';
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 + c.bobPhase * 0.4;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 6, Math.sin(a) * 6, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (c.kind === 'chai') {
        // Steaming Masala Chai Cup
        ctx.save();
        ctx.translate(c.x, cy);
        const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
        glow.addColorStop(0, 'rgba(245, 158, 11, 0.5)');
        glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 28, 0, Math.PI * 2);
        ctx.fill();

        // Terracotta kulhad cup
        ctx.fillStyle = '#D97706';
        ctx.beginPath();
        ctx.moveTo(-11, -8);
        ctx.lineTo(11, -8);
        ctx.lineTo(8, 12);
        ctx.lineTo(-8, 12);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FEF3C7';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Steam wisps
        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4, -12);
        ctx.quadraticCurveTo(-7, -18, -3, -23);
        ctx.moveTo(4, -12);
        ctx.quadraticCurveTo(7, -18, 3, -23);
        ctx.stroke();
        ctx.restore();
      } else if (c.kind === 'shield') {
        // Cyan Stunt Shield
        ctx.save();
        ctx.translate(c.x, cy);
        const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
        glow.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
        glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 28, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0284C7';
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(12, -8);
        ctx.lineTo(10, 6);
        ctx.lineTo(0, 15);
        ctx.lineTo(-10, 6);
        ctx.lineTo(-12, -8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private renderObstacles(ctx: CanvasRenderingContext2D): void {
    for (const o of this.obstacles) {
      if (!o.active) continue;

      if (o.telegraphTimer > 0 && o.kind === 'rickshaw') {
        // Warning telegraph at right edge of screen!
        const warnX = this.viewWidth - 26;
        const warnY = this.groundY - 46;
        const flash = Math.sin(performance.now() * 0.025) > 0;
        ctx.save();
        ctx.fillStyle = flash ? '#EF4444' : '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(warnX - 28, warnY);
        ctx.lineTo(warnX - 8, warnY - 14);
        ctx.lineTo(warnX - 8, warnY + 14);
        ctx.closePath();
        ctx.fill();

        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText('AUTO!', warnX - 34, warnY + 5);
        ctx.restore();
        continue;
      }

      const oy =
        o.kind === 'drone' ? o.y + Math.sin(o.bobPhase) * 8 : o.y;

      ctx.save();
      if (o.kind === 'barricade') {
        // Street sawhorse barricade
        ctx.fillStyle = '#334155';
        ctx.fillRect(o.x + 6, oy + 12, 7, o.h - 12);
        ctx.fillRect(o.x + o.w - 13, oy + 12, 7, o.h - 12);

        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(o.x, oy, o.w, 20);
        // Hazard stripes
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(o.x + 8, oy, 9, 20);
        ctx.fillRect(o.x + 28, oy, 9, 20);
        ctx.strokeStyle = '#FEF3C7';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(o.x, oy, o.w, 20);
      } else if (o.kind === 'crate_stack') {
        // Two stacked wooden crates
        const halfH = o.h / 2;
        for (let i = 0; i < 2; i++) {
          const cy = oy + i * halfH;
          ctx.fillStyle = i === 0 ? '#92400E' : '#78350F';
          ctx.fillRect(o.x + (i === 0 ? 3 : 0), cy, o.w - (i === 0 ? 6 : 0), halfH - 2);
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 2;
          ctx.strokeRect(o.x + (i === 0 ? 3 : 0), cy, o.w - (i === 0 ? 6 : 0), halfH - 2);
          // Cross brace
          ctx.beginPath();
          ctx.moveTo(o.x + 5, cy + 4);
          ctx.lineTo(o.x + o.w - 5, cy + halfH - 6);
          ctx.stroke();
        }
      } else if (o.kind === 'overhead_sign') {
        // Hanging bazaar signboard (slide under!)
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(o.x + 14, 0);
        ctx.lineTo(o.x + 14, oy);
        ctx.moveTo(o.x + o.w - 14, 0);
        ctx.lineTo(o.x + o.w - 14, oy);
        ctx.stroke();

        ctx.fillStyle = '#1E1B4B';
        ctx.fillRect(o.x, oy, o.w, o.h);
        ctx.strokeStyle = '#F43F5E';
        ctx.lineWidth = 3;
        ctx.strokeRect(o.x, oy, o.w, o.h);

        ctx.fillStyle = '#FDA4AF';
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SLIDE ↓', o.x + o.w / 2, oy + 32);
      } else if (o.kind === 'drone') {
        // Security spotlight drone
        ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
        ctx.beginPath();
        ctx.moveTo(o.x + 12, oy + o.h);
        ctx.lineTo(o.x + o.w - 12, oy + o.h);
        ctx.lineTo(o.x + o.w + 8, this.groundY);
        ctx.lineTo(o.x - 8, this.groundY);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(o.x, oy + 8, o.w, o.h - 8, 10);
        ctx.fill();
        ctx.stroke();

        // Eye sensor
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(o.x + 16, oy + 22, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (o.kind === 'rickshaw') {
        // Black & yellow auto-rickshaw
        // Headlight cone
        const beam = ctx.createLinearGradient(o.x, oy + 36, o.x - 90, oy + 36);
        beam.addColorStop(0, 'rgba(253, 224, 71, 0.48)');
        beam.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(o.x, oy + 34);
        ctx.lineTo(o.x - 95, oy + 14);
        ctx.lineTo(o.x - 95, oy + 58);
        ctx.closePath();
        ctx.fill();

        // Canopy & body
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(o.x + 8, oy + 4, o.w - 14, 28);
        ctx.fillStyle = '#18181B';
        ctx.fillRect(o.x, oy + 24, o.w, 28);
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 2;
        ctx.strokeRect(o.x, oy + 24, o.w, 28);

        // Windshield
        ctx.fillStyle = '#BAE6FD';
        ctx.fillRect(o.x + 12, oy + 9, 18, 15);

        // Wheels
        ctx.fillStyle = '#09090B';
        ctx.beginPath();
        ctx.arc(o.x + 18, oy + o.h - 6, 10, 0, Math.PI * 2);
        ctx.arc(o.x + o.w - 18, oy + o.h - 6, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E4E4E7';
        ctx.beginPath();
        ctx.arc(o.x + 18, oy + o.h - 6, 4, 0, Math.PI * 2);
        ctx.arc(o.x + o.w - 18, oy + o.h - 6, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderAfterimages(ctx: CanvasRenderingContext2D): void {
    for (const a of this.afterimages) {
      if (!a.active) continue;
      ctx.save();
      ctx.globalAlpha = a.alpha * 0.55;
      ctx.fillStyle = a.color;
      const h = a.sliding ? 34 : 72;
      const w = a.sliding ? 44 : 28;
      ctx.beginPath();
      ctx.roundRect(a.x - w / 2, a.y - h, w, h, 8);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderHero(ctx: CanvasRenderingContext2D): void {
    // Blink during invulnerability frames
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(this.playerX, this.playerY);

    // Ground shadow
    const heightOffGround = Math.max(0, this.groundY - this.playerY);
    const shadowScale = clamp(1 - heightOffGround / 280, 0.35, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(
      0,
      heightOffGround + 2,
      24 * shadowScale,
      6 * shadowScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Rotate around center if double-jump flipping
    if (this.flipAngle > 0) {
      ctx.translate(0, -36);
      ctx.rotate(this.flipAngle);
      ctx.translate(0, 36);
    }

    ctx.scale(this.squashX, this.squashY);

    // Chai Fever golden aura
    if (this.chaiFeverTimer > 0) {
      const aura = ctx.createRadialGradient(0, -38, 8, 0, -38, 56);
      aura.addColorStop(0, 'rgba(245, 158, 11, 0.45)');
      aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -38, 56, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dash speed cone
    if (this.dashTimer > 0) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(24, -54);
      ctx.lineTo(36, -38);
      ctx.lineTo(24, -20);
      ctx.stroke();
    }

    if (this.sliding) {
      // Sliding superhero pose (low profile!)
      ctx.save();
      ctx.translate(0, -18);
      ctx.rotate(-0.35);

      // Flowing jacket tail
      ctx.fillStyle = '#1E3A8A';
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.quadraticCurveTo(
        -38,
        -12 + Math.sin(this.jacketWave) * 5,
        -46,
        2
      );
      ctx.lineTo(-14, 8);
      ctx.closePath();
      ctx.fill();

      // Legs stretched forward
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(4, 2, 26, 11);
      // Boots
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(24, 2, 8, 11);

      // Torso in blue jacket
      ctx.fillStyle = '#1D4ED8';
      ctx.beginPath();
      ctx.roundRect(-16, -12, 26, 22, 6);
      ctx.fill();

      // Head + Aviators
      ctx.fillStyle = '#D99B66';
      ctx.beginPath();
      ctx.arc(-6, -20, 10, 0, Math.PI * 2);
      ctx.fill();
      // Hair
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-8, -24, 9, Math.PI, 0);
      ctx.fill();
      // Aviators
      ctx.fillStyle = '#020617';
      ctx.fillRect(-3, -23, 10, 5);
      ctx.restore();
    } else {
      // Upright / Running / Jumping Hero
      const legSwing = this.grounded ? Math.sin(this.runCycle) * 14 : 8;
      const armSwing = this.grounded ? Math.cos(this.runCycle) * 12 : -10;

      // Flowing Midnight-Blue Jacket Cape Tails
      ctx.fillStyle = this.dashTimer > 0 ? '#0284C7' : '#1E3A8A';
      ctx.beginPath();
      ctx.moveTo(-6, -54);
      ctx.quadraticCurveTo(
        -30,
        -48 + Math.sin(this.jacketWave) * 8,
        -42,
        -30 + Math.cos(this.jacketWave) * 6
      );
      ctx.lineTo(-12, -26);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#60A5FA';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Back leg
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2, -28);
      ctx.lineTo(-4 - legSwing, -6);
      ctx.stroke();

      // Front leg
      ctx.strokeStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(2, -28);
      ctx.lineTo(4 + legSwing, -6);
      ctx.stroke();

      // Gold-trimmed boots
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(-9 - legSwing, -8, 12, 7);
      ctx.fillRect(0 + legSwing, -8, 12, 7);

      // Torso (Open Midnight Jacket + Crisp Shirt)
      ctx.fillStyle = '#1D4ED8';
      ctx.beginPath();
      ctx.roundRect(-12, -56, 24, 30, 6);
      ctx.fill();
      // Inner collar / shirt stripe
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(-2, -55, 6, 20);

      // Gold belt buckle
      ctx.fillStyle = '#FBBF24';
      ctx.fillRect(-10, -30, 20, 4);

      // Front Arm
      ctx.strokeStyle = '#2563EB';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(2, -50);
      ctx.lineTo(10 + armSwing * 0.6, -34);
      ctx.stroke();

      // Head
      ctx.fillStyle = '#D99B66';
      ctx.beginPath();
      ctx.arc(2, -67, 11.5, 0, Math.PI * 2);
      ctx.fill();

      // Styled Hair
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(0, -71, 11, Math.PI * 0.9, Math.PI * 2.05);
      ctx.fill();
      // Mustache
      ctx.fillRect(3, -64, 8, 2.5);

      // Iconic Aviator Sunglasses with amber glint
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.roundRect(2, -71, 12, 6, 2);
      ctx.fill();
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(4, -70, 4, 2);
    }

    // Stunt Shield Ring
    if (this.hasShield) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -38, 44, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;

      if (p.shape === 'rect') {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      } else if (p.shape === 'spark') {
        ctx.fillRect(-p.size * 1.4, -1.5, p.size * 2.8, 3);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderCallouts(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';
    for (const t of this.callouts) {
      if (!t.active) continue;
      const alpha = clamp(t.life / t.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.font = '800 16px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#090D1F';
      ctx.fillText(t.text, t.x + 1.5, t.y + 1.5);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }
}
