const WORLD_WIDTH = 420;
const BLOCK_WIDTH = 120;
const MIN_BLOCK_WIDTH = 92;
const BLOCK_HEIGHT = 44;
const BEVEL_H = 7;
const HOOK_HEIGHT = 18;
const CABLE_LENGTH = 132;
const PIVOT_ABOVE_TOP = 232;
const MAX_LIVES = 3;
const PERFECT_TOLERANCE = 8;
const GRAVITY = 1550;
const INK_COLOR = '#3d2b24';

const FACADE_PALETTE = [
  // Terracotta
  { face: '#d97c5d', light: '#ea9c80', side: '#a8553b', trim: '#f2e4cc', shutter: '#5c4b40', awning: '#4e7a52' },
  // Warm Plaster Cream
  { face: '#f0dfc1', light: '#fbf1de', side: '#cab38e', trim: '#e4d4b7', shutter: '#7a5a42', awning: '#c95345' },
  // Sage Olive
  { face: '#8ca87d', light: '#abc59c', side: '#657f59', trim: '#efe3cd', shutter: '#4f5d47', awning: '#c95345' },
  // Dusty Mediterranean Blue
  { face: '#749bb2', light: '#94b8cd', side: '#527488', trim: '#efe3cd', shutter: '#6e5240', awning: '#d48248' },
  // Honey Ochre
  { face: '#e5b86f', light: '#f5d193', side: '#b68945', trim: '#f4e7d2', shutter: '#6c513e', awning: '#4e7a52' },
  // Muted Rose Stucco
  { face: '#d48c84', light: '#e7aca5', side: '#a25f58', trim: '#f0e3cf', shutter: '#594a44', awning: '#5b7b8f' },
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerpColor(c1, c2, t) {
  const f = clamp(t, 0, 1);
  return [
    Math.round(lerp(c1[0], c2[0], f)),
    Math.round(lerp(c1[1], c2[1], f)),
    Math.round(lerp(c1[2], c2[2], f)),
  ];
}

function rgbStr(rgb, alpha = 1) {
  if (alpha >= 0.999) {
    return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  }
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
}

function hslColor(hue, sat, light) {
  return `hsl(${Math.round(hue % 360)}, ${sat}%, ${light}%)`;
}

function makeStars(count) {
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: Math.random(),
      y: Math.random(),
      r: 0.7 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      speed: 1.2 + Math.random() * 2.4,
    });
  }
  return stars;
}

function makeClouds(count) {
  const clouds = [];
  for (let i = 0; i < count; i += 1) {
    clouds.push({
      x: Math.random() * WORLD_WIDTH - WORLD_WIDTH * 0.5,
      yOffset: 95 + i * 82 + Math.random() * 24,
      w: 84 + Math.random() * 78,
      h: 26 + Math.random() * 14,
      vx: (i % 2 === 0 ? 1 : -1) * (4 + Math.random() * 7),
      alpha: 0.72 + Math.random() * 0.2,
    });
  }
  return clouds;
}

function makeVillageHouses() {
  const houses = [];
  const wallColors = ['#efe0c4', '#e5cdb0', '#d9a48d', '#f2e6cf', '#ccbda4'];
  const roofColors = ['#c96c4d', '#b85c42', '#d27e58', '#a8573f'];
  let cursor = -340;
  let idx = 0;
  while (cursor < 340) {
    const w = 26 + ((idx * 19) % 24);
    const h = 34 + ((idx * 29) % 44);
    houses.push({
      x: cursor,
      w,
      h,
      wall: wallColors[idx % wallColors.length],
      roof: roofColors[(idx * 3) % roofColors.length],
      hasCypress: idx % 3 === 1,
      hillOffset: 10 + ((idx * 13) % 26),
    });
    cursor += w - 2 + ((idx * 7) % 10);
    idx += 1;
  }
  return houses;
}

const SKY_KEYFRAMES = [
  { floor: 0, top: [196, 152, 150], bottom: [249, 214, 152] },   // Golden Hour Dusty Rose -> Apricot
  { floor: 10, top: [138, 88, 120], bottom: [244, 154, 108] },   // Sunset Plum -> Peach
  { floor: 22, top: [58, 52, 92], bottom: [196, 120, 128] },     // Twilight Lavender -> Dusty Coral
  { floor: 36, top: [24, 28, 56], bottom: [74, 64, 108] },       // Storybook Night -> Deep Indigo
];

export class SkylineStackGame {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.callbacks = callbacks;

    this.dpr = 1;
    this.viewW = 420;
    this.viewH = 720;
    this.scale = 1;

    this.state = 'title';
    this.phase = 'swinging';
    this.phaseTimer = 0;

    this.score = 0;
    this.bestScore = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.lives = MAX_LIVES;
    this.bestMilestoneCrossed = false;

    this.blocks = [];
    this.activeBlock = null;
    this.fallingBlock = null;
    this.wrecking = null;
    this.debris = [];
    this.particles = [];
    this.rings = [];
    this.popups = [];

    this.swingPhase = 0;
    this.swingAngle = 0;
    this.swayPhase = 0;
    this.swayAmplitude = 0;

    this.cameraY = 0;
    this.targetCameraY = 0;
    this.pivotY = PIVOT_ABOVE_TOP + BLOCK_HEIGHT;
    this.targetPivotY = PIVOT_ABOVE_TOP + BLOCK_HEIGHT;

    this.shakeTime = 0;
    this.shakeIntensity = 0;

    this.stars = makeStars(64);
    this.clouds = makeClouds(6);
    this.villageHouses = makeVillageHouses();

    this.hueBase = 195 + Math.random() * 140;
    this.elapsed = 0;
    this.lastFrameTime = 0;
    this.rafId = null;

    this.motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    this.reducedMotion = Boolean(this.motionQuery?.matches);
    if (this.motionQuery?.addEventListener) {
      this.motionQuery.addEventListener('change', (e) => {
        this.reducedMotion = e.matches;
      });
    }

    this._initTower(true);
    this.resize();
  }

  // Tuned logarithmic difficulty curve: approachable through 10, demanding at 20+.
  getSwingSpeed(floor) {
    return 1.65 + 1.55 * Math.log(1 + floor * 0.7);
  }

  getSwingMaxAngle(floor) {
    return Math.min(1.12, 0.80 + 0.18 * Math.log(1 + floor * 0.35));
  }

  getBlockWidth(floor) {
    if (floor <= 12) return BLOCK_WIDTH;
    return Math.max(MIN_BLOCK_WIDTH, BLOCK_WIDTH - (floor - 12) * 2);
  }

  setBestScore(bestScore) {
    this.bestScore = Math.max(0, Math.floor(Number(bestScore) || 0));
  }

  canUseWreckingBall() {
    return this.state === 'playing' && this.phase === 'swinging' && this.blocks.length > 1;
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect?.width || window.innerWidth));
    const height = Math.max(1, Math.floor(rect?.height || window.innerHeight));

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = width;
    this.viewH = height;

    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);

    const widthScale = width / WORLD_WIDTH;
    const heightScale = height / 640;
    this.scale = clamp(Math.min(widthScale, heightScale * 1.15), 0.55, 2.2);

    if (this.rafId === null) {
      this.renderNow();
    }
  }

  startLoop() {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(Math.max((now - this.lastFrameTime) / 1000, 0), 0.05);
      this.lastFrameTime = now;
      this.update(dt);
      this.render();
      if (this.rafId !== null) {
        this.rafId = window.requestAnimationFrame(tick);
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  stopLoop() {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  renderNow() {
    this.render();
  }

  _blockHue(floor) {
    return (this.hueBase + floor * 12) % 360;
  }

  _getBlockSway(floorIndex) {
    if (floorIndex <= 0 || this.swayAmplitude <= 0.1) return 0;
    const heightFactor = clamp(floorIndex / 14, 0, 1);
    return Math.sin(this.swayPhase) * this.swayAmplitude * heightFactor;
  }

  _updateCameraTargets() {
    const topSurfaceY = this.blocks.length * BLOCK_HEIGHT;
    this.targetCameraY = Math.max(0, (this.blocks.length - 2.6) * BLOCK_HEIGHT);
    this.targetPivotY = topSurfaceY + PIVOT_ABOVE_TOP;
  }

  _initTower(isPreview = false) {
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.lives = MAX_LIVES;
    this.bestMilestoneCrossed = false;

    this.debris = [];
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.fallingBlock = null;
    this.wrecking = null;
    this.phaseTimer = 0;
    this.shakeTime = 0;
    this.swayAmplitude = 0;
    this.swayPhase = 0;
    this.hueBase = 190 + Math.floor(Math.random() * 140);

    // Foundation lobby block at y = 0
    this.blocks = [
      {
        x: 0,
        y: 0,
        w: BLOCK_WIDTH,
        hue: this._blockHue(0),
        floor: 0,
        offsetFromPrev: 0,
        perfectFlash: 0,
        wobbleAmp: 0,
        wobbleTime: 0,
      },
    ];

    this._updateCameraTargets();
    this.cameraY = this.targetCameraY;
    this.pivotY = this.targetPivotY;

    this.swingPhase = isPreview ? 0.3 : (Math.random() > 0.5 ? 0.85 : -0.85);
    this._spawnNextBlock(isPreview);
  }

  _spawnNextBlock(isPreview = false) {
    const floor = this.blocks.length;
    const speed = isPreview ? 1.45 : this.getSwingSpeed(floor - 1);
    const maxAngle = isPreview ? 0.55 : this.getSwingMaxAngle(floor - 1);
    const width = isPreview ? BLOCK_WIDTH : this.getBlockWidth(floor);

    this.swingAngle = Math.sin(this.swingPhase) * maxAngle;
    this.activeBlock = {
      w: width,
      h: BLOCK_HEIGHT,
      hue: this._blockHue(floor),
      floor,
      speed,
      maxAngle,
      jawsOpen: 0,
    };
    this.phase = 'swinging';
    this.callbacks.onPhaseChange?.(this.phase);
  }

  startNewGame() {
    this.state = 'playing';
    this._initTower(false);
    this.startLoop();
    this.callbacks.onStateChange?.(this.state);
    this.callbacks.onLivesChange?.(this.lives);
    this.callbacks.onScoreChange?.({
      score: 0,
      combo: 0,
      maxCombo: 0,
      bestScore: this.bestScore,
    });
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.stopLoop();
    this.callbacks.onStateChange?.(this.state);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.startLoop();
    this.callbacks.onStateChange?.(this.state);
  }

  revive() {
    if (this.state !== 'gameover') return;
    this.lives = MAX_LIVES;
    this.state = 'playing';
    this.phaseTimer = 0;
    this.fallingBlock = null;
    this.wrecking = null;
    this.swayAmplitude = Math.min(this.swayAmplitude, 4);

    const top = this.blocks[this.blocks.length - 1];
    const topX = top.x + this._getBlockSway(this.blocks.length - 1);
    this._spawnSparkles(topX, top.y + BLOCK_HEIGHT, top.w, 22, true);
    this._spawnPopup(topX, top.y + BLOCK_HEIGHT + 34, 'REVIVED! +3 ♥', '#fda4af');

    this._spawnNextBlock(false);
    this.startLoop();
    this.callbacks.onLivesChange?.(this.lives);
    this.callbacks.onStateChange?.(this.state);
    this.callbacks.onRevive?.();
  }

  triggerWreckingBall() {
    if (!this.canUseWreckingBall()) return false;
    this.phase = 'wrecking';
    this.activeBlock = null;
    const targetIdx = this.blocks.length - 1;
    const side = targetIdx % 2 === 0 ? 1 : -1;

    this.wrecking = {
      progress: 0,
      smashed: false,
      targetIndex: targetIdx,
      side,
    };

    this.callbacks.onPhaseChange?.(this.phase);
    this.callbacks.onWreckingSwing?.();
    return true;
  }

  _getHangingPose(angle) {
    const hookX = Math.sin(angle) * CABLE_LENGTH;
    const hookY = this.pivotY - Math.cos(angle) * CABLE_LENGTH;
    const blockBottomY = hookY - HOOK_HEIGHT - BLOCK_HEIGHT;
    return {
      hookX,
      hookY,
      blockBottomY,
      blockAngle: angle * 0.42,
    };
  }

  dropBlock() {
    if (this.state !== 'playing' || this.phase !== 'swinging' || !this.activeBlock) {
      return;
    }

    const pose = this._getHangingPose(this.swingAngle);
    this.fallingBlock = {
      x: pose.hookX,
      y: pose.blockBottomY,
      w: this.activeBlock.w,
      h: this.activeBlock.h,
      vy: -120,
      angle: pose.blockAngle,
      hue: this.activeBlock.hue,
      floor: this.activeBlock.floor,
    };
    this.activeBlock = null;
    this.phase = 'dropping';
    this.callbacks.onPhaseChange?.(this.phase);
    this.callbacks.onDrop?.();
  }

  _resolveDropImpact() {
    const fb = this.fallingBlock;
    this.fallingBlock = null;
    const topIdx = this.blocks.length - 1;
    const top = this.blocks[topIdx];
    const topSurfaceX = top.x + this._getBlockSway(topIdx);
    const dx = fb.x - topSurfaceX;
    const landTolerance = top.w * 0.5;
    const precariousThreshold = top.w * 0.34;

    // 1. Miss (> 50% overhanging or complete air miss)
    if (Math.abs(dx) > landTolerance) {
      const dir = Math.sign(dx || 1);
      const isEdgeTip = Math.abs(dx) < (top.w + fb.w) * 0.5;
      const pivotY = this.blocks.length * BLOCK_HEIGHT;

      if (isEdgeTip) {
        const pivotX = topSurfaceX + dir * (top.w * 0.5);
        const rx0 = dir * Math.max(4, Math.abs(fb.x - pivotX));
        const ry0 = fb.h * 0.5;
        const iNorm = (fb.w * fb.w + fb.h * fb.h) / 12 + rx0 * rx0 + ry0 * ry0;
        const overhangFrac = clamp(
          (Math.abs(dx) - landTolerance) / (fb.w * 0.5),
          0,
          1
        );

        this.debris.push({
          mode: 'tipping',
          dir,
          supportIdx: topIdx,
          pivotY,
          rx0,
          ry0,
          iNorm,
          detachAngle: lerp(1.22, 0.72, overhangFrac),
          x: fb.x,
          y: pivotY,
          w: fb.w,
          h: fb.h,
          vx: 0,
          vy: 0,
          angle: 0,
          angularVel: dir * (1.2 + overhangFrac * 2.8),
          hue: fb.hue,
          floor: fb.floor,
          alpha: 1,
          life: 0,
          scrapeCooldown: 0,
          towerWallX: pivotX,
        });

        this._spawnCornerDust(pivotX, pivotY, 6);
        this.callbacks.onEdgeTip?.();
      } else {
        this.debris.push({
          mode: 'freefall',
          dir,
          x: fb.x,
          y: fb.y,
          w: fb.w,
          h: fb.h,
          vx: dir * 24,
          vy: fb.vy,
          angle: fb.angle,
          angularVel: dir * 1.1,
          hue: fb.hue,
          floor: fb.floor,
          alpha: 1,
          life: 0,
          scrapeCooldown: 0,
          towerWallX: null,
        });
      }

      this.combo = 0;
      this.lives = Math.max(0, this.lives - 1);
      this._spawnPopup(fb.x, fb.y + 30, '-1 ♥', '#fb7185');

      if (!this.reducedMotion) {
        this.shakeTime = 0.26;
        this.shakeIntensity = 7;
      }

      this.callbacks.onLivesChange?.(this.lives);
      this.callbacks.onMiss?.(this.lives);

      if (this.lives <= 0) {
        this.phase = 'failing';
        this.phaseTimer = isEdgeTip ? 0.78 : 0.45;
        this.callbacks.onPhaseChange?.(this.phase);
      } else {
        this.phase = 'recovering';
        this.phaseTimer = isEdgeTip ? 0.65 : 0.42;
        this.callbacks.onPhaseChange?.(this.phase);
      }
      return;
    }

    // 2. Perfect or Offset Land
    const isPerfect = Math.abs(dx) <= PERFECT_TOLERANCE;
    const isPrecarious = !isPerfect && Math.abs(dx) > precariousThreshold;
    const landedX = isPerfect ? top.x : top.x + dx;

    if (isPerfect) {
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.swayAmplitude = Math.max(0, this.swayAmplitude - 4);
    } else {
      this.combo = 0;
      if (this.blocks.length >= 3) {
        this.swayAmplitude = Math.min(28, this.swayAmplitude + Math.abs(dx) * 0.14);
      }
    }

    const wobbleRatio = isPrecarious
      ? clamp((Math.abs(dx) - precariousThreshold) / Math.max(1, landTolerance - precariousThreshold), 0, 1)
      : 0;
    const placed = {
      x: landedX,
      y: this.blocks.length * BLOCK_HEIGHT,
      w: fb.w,
      hue: fb.hue,
      floor: fb.floor,
      offsetFromPrev: isPerfect ? 0 : dx,
      perfectFlash: isPerfect ? 1 : 0,
      wobbleAmp: isPrecarious && !this.reducedMotion ? Math.sign(dx) * (0.04 + wobbleRatio * 0.14) : 0,
      wobbleTime: 0,
    };
    this.blocks.push(placed);
    this.score = this.blocks.length - 1;

    const placedVisualX = placed.x + this._getBlockSway(this.blocks.length - 1);

    if (isPerfect) {
      this._spawnRing(placedVisualX, placed.y, placed.w, this.combo >= 3);
      this._spawnSparkles(placedVisualX, placed.y, placed.w, 14, this.combo >= 3);
      this._spawnPopup(
        placedVisualX,
        placed.y + BLOCK_HEIGHT + 16,
        this.combo > 1 ? `PERFECT ×${this.combo}!` : 'PERFECT!',
        this.combo >= 3 ? '#fde047' : '#ffffff'
      );
      this.callbacks.onPerfect?.(this.combo);
    } else {
      if (isPrecarious) {
        this._spawnPopup(placedVisualX, placed.y + BLOCK_HEIGHT + 14, 'CLOSE CALL!', '#fde047');
      } else if (Math.abs(dx) > 26) {
        this._spawnPopup(placedVisualX, placed.y + BLOCK_HEIGHT + 14, 'OFF-CENTER!', '#fed7aa');
      }
      this.callbacks.onPlace?.(this.score);
    }

    this._afterFloorChanged();
    this._spawnNextBlock(false);
  }

  _afterFloorChanged() {
    let justBeatBest = false;
    if (this.bestScore > 0 && !this.bestMilestoneCrossed && this.score > this.bestScore) {
      this.bestMilestoneCrossed = true;
      justBeatBest = true;
      const top = this.blocks[this.blocks.length - 1];
      this._spawnSparkles(top.x, top.y + BLOCK_HEIGHT, BLOCK_WIDTH * 1.2, 24, true);
      this._spawnPopup(top.x, top.y + BLOCK_HEIGHT + 38, 'NEW RECORD!', '#fde047');
      this.callbacks.onNewBest?.();
    }

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }

    this._updateCameraTargets();
    this.callbacks.onScoreChange?.({
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      bestScore: this.bestScore,
      justBeatBest,
    });
  }

  _triggerGameOver() {
    this.state = 'gameover';
    this.phase = 'gameover';
    const isNewBest = this.score > 0 && this.score >= this.bestScore && this.bestMilestoneCrossed;
    this.callbacks.onPhaseChange?.(this.phase);
    this.callbacks.onStateChange?.(this.state);
    this.callbacks.onGameOver?.({
      score: this.score,
      maxCombo: this.maxCombo,
      bestScore: this.bestScore,
      isNewBest,
    });
  }

  _spawnRing(x, y, w, isGold) {
    this.rings.push({
      x,
      y,
      w,
      life: 0,
      maxLife: 0.42,
      isGold,
    });
  }

  _spawnSparkles(x, y, w, count, isGold) {
    const total = this.reducedMotion ? Math.ceil(count * 0.4) : count;
    const speedMult = this.reducedMotion ? 0.45 : 1;
    for (let i = 0; i < total; i += 1) {
      const edge = i % 2 === 0 ? -1 : 1;
      this.particles.push({
        x: x + edge * (w * 0.5) + (Math.random() - 0.5) * 16,
        y: y + Math.random() * 10,
        vx: (edge * (45 + Math.random() * 95) + (Math.random() - 0.5) * 40) * speedMult,
        vy: (65 + Math.random() * 145) * speedMult,
        size: 2.5 + Math.random() * 3.5,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        color: isGold ? '#fde047' : '#ffffff',
      });
    }
  }

  _spawnRubble(x, y, w, floor) {
    const pal = FACADE_PALETTE[(floor >= 0 ? floor : 0) % FACADE_PALETTE.length];
    const total = this.reducedMotion ? 8 : 20;
    const speedMult = this.reducedMotion ? 0.45 : 1;
    for (let i = 0; i < total; i += 1) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * w,
        y: y + Math.random() * BLOCK_HEIGHT,
        vx: (Math.random() - 0.5) * 260 * speedMult,
        vy: (80 + Math.random() * 200) * speedMult,
        size: 3 + Math.random() * 5,
        life: 0,
        maxLife: 0.5 + Math.random() * 0.35,
        color: i % 3 === 0 ? pal.trim : i % 2 === 0 ? pal.face : '#7a9e67',
      });
    }
  }

  _spawnCornerDust(x, y, count) {
    const total = this.reducedMotion ? Math.ceil(count * 0.5) : count;
    const speedMult = this.reducedMotion ? 0.45 : 1;
    for (let i = 0; i < total; i += 1) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 140 * speedMult,
        vy: (35 + Math.random() * 90) * speedMult,
        size: 2 + Math.random() * 2.5,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.22,
        color: i % 2 === 0 ? '#e2e8f0' : '#fef08a',
      });
    }
  }

  _spawnPopup(x, y, text, color) {
    this.popups.push({
      x,
      y,
      text,
      color,
      life: 0,
      maxLife: 0.8,
    });
  }

  update(dt) {
    this.elapsed += dt;

    for (const cloud of this.clouds) {
      cloud.x += cloud.vx * dt;
      if (cloud.x > WORLD_WIDTH * 0.7) cloud.x = -WORLD_WIDTH * 0.7;
      if (cloud.x < -WORLD_WIDTH * 0.7) cloud.x = WORLD_WIDTH * 0.7;
    }

    if (this.state === 'paused') {
      return;
    }

    const camEase = 1 - Math.exp(-6.5 * dt);
    this.cameraY = lerp(this.cameraY, this.targetCameraY, camEase);
    this.pivotY = lerp(this.pivotY, this.targetPivotY, camEase);

    if (this.swayAmplitude > 0.1 && !this.reducedMotion) {
      this.swayPhase += dt * 2.2;
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    // Swinging crane
    if ((this.state === 'playing' || this.state === 'title') && this.phase === 'swinging' && this.activeBlock) {
      this.swingPhase += this.activeBlock.speed * dt;
      this.swingAngle = Math.sin(this.swingPhase) * this.activeBlock.maxAngle;
    }

    // Falling block under gravity
    if (this.state === 'playing' && this.phase === 'dropping' && this.fallingBlock) {
      const fb = this.fallingBlock;
      fb.vy -= GRAVITY * dt;
      fb.y += fb.vy * dt;
      fb.angle = lerp(fb.angle, 0, 1 - Math.exp(-14 * dt));

      const topSurfaceY = this.blocks.length * BLOCK_HEIGHT;
      if (fb.y <= topSurfaceY) {
        fb.y = topSurfaceY;
        this._resolveDropImpact();
      }
    }

    // Brief recovery beat after a non-fatal miss
    if (this.state === 'playing' && this.phase === 'recovering') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this._spawnNextBlock(false);
      }
    }

    // Brief watch-it-fall beat before Game Over on final miss
    if (this.state === 'playing' && this.phase === 'failing') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this._triggerGameOver();
      }
    }

    // Wrecking ball sweep
    if (this.state === 'playing' && this.phase === 'wrecking' && this.wrecking) {
      this.wrecking.progress += dt / 0.85;

      if (!this.wrecking.smashed && this.wrecking.progress >= 0.48) {
        this.wrecking.smashed = true;
        if (this.blocks.length > 1) {
          const removedIdx = this.blocks.length - 1;
          const removed = this.blocks.pop();
          const visualX = removed.x + this._getBlockSway(removedIdx);

          this.debris.push({
            mode: 'freefall',
            dir: -this.wrecking.side,
            x: visualX,
            y: removed.y,
            w: removed.w,
            h: BLOCK_HEIGHT,
            vx: -this.wrecking.side * 240,
            vy: 150,
            angle: 0,
            angularVel: this.wrecking.side * 5.2,
            hue: removed.hue,
            floor: removed.floor,
            alpha: 1,
            life: 0,
            scrapeCooldown: 0,
            towerWallX: null,
          });

          this._spawnRing(visualX, removed.y, removed.w * 1.15, true);
          this._spawnRubble(visualX, removed.y, removed.w, removed.floor);
          this._spawnPopup(visualX, removed.y + BLOCK_HEIGHT + 24, 'SMASHED!', '#ffe07d');

          if (!this.reducedMotion) {
            this.shakeTime = 0.3;
            this.shakeIntensity = 9;
          }

          this.combo = 0;
          this.score = this.blocks.length - 1;
          this.swayAmplitude = Math.max(0, this.swayAmplitude - Math.abs(removed.offsetFromPrev || 0) * 0.14);
          this._updateCameraTargets();

          this.callbacks.onWreckingSmash?.();
          this.callbacks.onScoreChange?.({
            score: this.score,
            combo: this.combo,
            maxCombo: this.maxCombo,
            bestScore: this.bestScore,
          });
        }
      }

      if (this.wrecking.progress >= 1) {
        this.wrecking = null;
        this._spawnNextBlock(false);
      }
    }

    // Fade perfect flashes & decay precarious balance wobbles
    for (let i = Math.max(0, this.blocks.length - 12); i < this.blocks.length; i += 1) {
      const blk = this.blocks[i];
      if (blk.perfectFlash > 0) {
        blk.perfectFlash = Math.max(0, blk.perfectFlash - dt * 2.5);
      }
      if (blk.wobbleAmp && Math.abs(blk.wobbleAmp) > 0.001) {
        blk.wobbleTime = (blk.wobbleTime || 0) + dt * 15;
        blk.wobbleAmp *= Math.exp(-5.0 * dt);
        if (Math.abs(blk.wobbleAmp) <= 0.001) {
          blk.wobbleAmp = 0;
        }
      }
    }

    // Debris physics (corner-pivot tipping + freefall bounce/roll)
    for (let i = this.debris.length - 1; i >= 0; i -= 1) {
      const d = this.debris[i];
      d.life = (d.life || 0) + dt;
      if (d.scrapeCooldown > 0) {
        d.scrapeCooldown = Math.max(0, d.scrapeCooldown - dt);
      }

      if (d.mode === 'tipping') {
        const subDt = dt * 0.5;
        for (let s = 0; s < 2; s += 1) {
          const cosA = Math.cos(d.angle);
          const sinA = Math.sin(d.angle);
          const rx = d.rx0 * cosA + d.ry0 * sinA;
          const ry = -d.rx0 * sinA + d.ry0 * cosA;
          const alpha = (GRAVITY * 1.15 * rx) / d.iNorm;

          d.angularVel += alpha * subDt;
          d.angle += d.angularVel * subDt;

          const supportIdxClamped = Math.min(d.supportIdx, this.blocks.length - 1);
          const support = this.blocks[supportIdxClamped];
          const supportX = support
            ? support.x + this._getBlockSway(supportIdxClamped)
            : 0;
          const supportHalfW = (support ? support.w : BLOCK_WIDTH) * 0.5;
          const livePivotX = supportX + d.dir * supportHalfW;

          d.x = livePivotX + rx;
          d.y = d.pivotY + ry - d.h * 0.5;
          d.towerWallX = livePivotX;

          // If the tipping block strikes any protruding lower block, detach immediately with real impulse
          const hitLower = this._checkTippingLowerCollision(d, livePivotX);
          if (hitLower || Math.abs(d.angle) >= d.detachAngle) {
            d.mode = 'freefall';
            d.vx = d.dir * Math.max(55, Math.abs(d.angularVel * ry) * 0.72) + d.dir * 32;
            d.vy = hitLower ? Math.max(40, -d.angularVel * rx * 0.5) : -d.angularVel * rx - 30;
            d.detachGrace = hitLower ? 0.04 : 0.08;
            if (hitLower) {
              this._resolveDebrisTowerCollisions(d);
            } else {
              this._spawnCornerDust(livePivotX, d.pivotY, 5);
            }
            break;
          }
        }
        continue;
      }

      if (d.detachGrace > 0) {
        d.detachGrace = Math.max(0, d.detachGrace - dt);
      }

      const freeSubDt = dt / 3;
      for (let s = 0; s < 3; s += 1) {
        d.x += d.vx * freeSubDt;
        d.y += d.vy * freeSubDt;
        d.vy -= GRAVITY * freeSubDt;
        d.angle += d.angularVel * freeSubDt;
        this._resolveDebrisTowerCollisions(d);
      }

      if (d.life > 1.8 || d.y < this.cameraY - 220) {
        d.alpha -= dt * 0.85;
      }
      if (d.alpha <= 0 || d.y < this.cameraY - 460) {
        this.debris.splice(i, 1);
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 320 * dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
      }
    }

    // Rings
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      this.rings[i].life += dt;
      if (this.rings[i].life >= this.rings[i].maxLife) {
        this.rings.splice(i, 1);
      }
    }

    // Popups
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      this.popups[i].life += dt;
      this.popups[i].y += 28 * dt;
      if (this.popups[i].life >= this.popups[i].maxLife) {
        this.popups.splice(i, 1);
      }
    }
  }

  _getDebrisCorners(d) {
    const hw = d.w * 0.5;
    const hh = d.h * 0.5;
    const cx = d.x;
    const cy = d.y + hh;
    const cosA = Math.cos(d.angle);
    const sinA = Math.sin(d.angle);
    // Canvas rotate(+angle) is CW; in world coords (+x right, +y up):
    // x' = x*cos + y*sin, y' = -x*sin + y*cos
    return [
      { x: cx + (-hw * cosA + hh * sinA), y: cy + (hw * sinA + hh * cosA) },
      { x: cx + (hw * cosA + hh * sinA), y: cy + (-hw * sinA + hh * cosA) },
      { x: cx + (hw * cosA - hh * sinA), y: cy + (-hw * sinA - hh * cosA) },
      { x: cx + (-hw * cosA - hh * sinA), y: cy + (hw * sinA - hh * cosA) },
    ];
  }

  _checkTippingLowerCollision(d) {
    const corners = this._getDebrisCorners(d);
    const minK = Math.max(0, d.supportIdx - 4);
    for (let k = d.supportIdx - 1; k >= minK; k -= 1) {
      const blk = this.blocks[k];
      const blkX = blk.x + this._getBlockSway(k);
      const left = blkX - blk.w * 0.5;
      const right = blkX + blk.w * 0.5;
      const bottom = blk.y;
      const top = blk.y + BLOCK_HEIGHT;

      for (const c of corners) {
        if (c.x > left && c.x < right && c.y > bottom && c.y < top) {
          return true;
        }
      }
    }
    return false;
  }

  _applyCornerImpulse(d, contactX, contactY, nx, ny, restitution, friction, outDir) {
    const cx = d.x;
    const cy = d.y + d.h * 0.5;
    const rx = contactX - cx;
    const ry = contactY - cy;
    const invI = 12 / (d.w * d.w + d.h * d.h);

    // Velocity of contact point under CW angularVel (omega_z = -d.angularVel):
    // v_p = v + omega x r = (vx + omega*ry, vy - omega*rx)
    const vpx = d.vx + d.angularVel * ry;
    const vpy = d.vy - d.angularVel * rx;
    const vDotN = vpx * nx + vpy * ny;

    if (vDotN < 0) {
      // Cross product r x n (scalar z) for omega_z; convert sign for CW angularVel
      const rCrossN = rx * ny - ry * nx;
      const denom = 1 + rCrossN * rCrossN * invI;
      const j = (-(1 + restitution) * vDotN) / denom;

      d.vx += j * nx;
      d.vy += j * ny;
      // Change in CW angularVel is -(r x (j*n)) * invI
      d.angularVel = clamp(d.angularVel - j * rCrossN * invI, -11, 11);

      // Tangential friction impulse so the block rolls naturally along edges
      const tx = -ny;
      const ty = nx;
      const vDotT = vpx * tx + vpy * ty;
      const rCrossT = rx * ty - ry * tx;
      const denomT = 1 + rCrossT * rCrossT * invI;
      const maxF = j * friction;
      const jt = clamp(-vDotT / denomT, -maxF, maxF);

      d.vx += jt * tx;
      d.vy += jt * ty;
      d.angularVel = clamp(d.angularVel - jt * rCrossT * invI, -11, 11);
    }

    // Gentle outward bias away from tower so it never stalls flat on a lip
    if (ny > 0.5 && Math.abs(d.vx) < 72) {
      d.vx = outDir * 78;
      d.angularVel = clamp(d.angularVel + outDir * 1.4, -11, 11);
    }
  }

  _resolveDebrisTowerCollisions(d) {
    const hw = d.w * 0.5;
    const hh = d.h * 0.5;
    const invMin = -1;

    // 1. Check all 4 rotated corners against every overlapping tower block
    for (let k = this.blocks.length - 1; k >= 0; k -= 1) {
      if (d.detachGrace > 0 && k === d.supportIdx) continue;
      const blk = this.blocks[k];
      const blkX = blk.x + this._getBlockSway(k);
      const left = blkX - blk.w * 0.5;
      const right = blkX + blk.w * 0.5;
      const bottom = blk.y;
      const top = blk.y + BLOCK_HEIGHT;

      // Quick broadphase using max radius
      const maxR = Math.hypot(hw, hh);
      const cx0 = d.x;
      const cy0 = d.y + hh;
      if (cy0 + maxR <= bottom || cy0 - maxR >= top) continue;
      if (cx0 + maxR <= left || cx0 - maxR >= right) continue;

      const corners = this._getDebrisCorners(d);
      let deepest = 0;
      let hit = null;

      for (const c of corners) {
        if (c.x <= left || c.x >= right || c.y <= bottom || c.y >= top) continue;
        const penLeft = c.x - left;
        const penRight = right - c.x;
        const penBottom = c.y - bottom;
        const penTop = top - c.y;
        const minPen = Math.min(penLeft, penRight, penBottom, penTop);

        if (minPen > deepest) {
          deepest = minPen;
          if (minPen === penTop) {
            hit = { x: c.x, y: top, nx: 0, ny: 1, pen: penTop };
          } else if (minPen === penRight) {
            hit = { x: right, y: c.y, nx: 1, ny: 0, pen: penRight };
          } else if (minPen === penLeft) {
            hit = { x: left, y: c.y, nx: -1, ny: 0, pen: penLeft };
          } else {
            hit = { x: c.x, y: bottom, nx: 0, ny: invMin, pen: penBottom };
          }
        }
      }

      if (hit) {
        const outDir = Math.sign((d.x - blkX) || d.dir || 1);
        d.x += hit.nx * hit.pen;
        d.y += hit.ny * hit.pen;
        this._applyCornerImpulse(d, hit.x, hit.y, hit.nx, hit.ny, 0.34, 0.42, outDir);
        d.dir = hit.nx !== 0 ? hit.nx : outDir;

        if (d.scrapeCooldown <= 0) {
          this._spawnCornerDust(hit.x, hit.y, 4);
          d.scrapeCooldown = 0.1;
        }
      }
    }

    // 2. Check rotated corners against the ground foundation pedestal (top at y = 0)
    const pedHalfW = BLOCK_WIDTH * 0.5 + 28;
    if (d.y - hh < 0 && d.y + hh > -BLOCK_HEIGHT) {
      const corners = this._getDebrisCorners(d);
      let maxPen = 0;
      let hitCorner = null;
      for (const c of corners) {
        if (c.x > -pedHalfW && c.x < pedHalfW && c.y < 0 && c.y > -BLOCK_HEIGHT) {
          const pen = -c.y;
          if (pen > maxPen) {
            maxPen = pen;
            hitCorner = c;
          }
        }
      }
      if (hitCorner) {
        const outDir = Math.sign(d.x || d.dir || 1);
        d.y += maxPen;
        this._applyCornerImpulse(d, hitCorner.x, 0, 0, 1, 0.32, 0.45, outDir);
        if (d.scrapeCooldown <= 0) {
          this._spawnCornerDust(hitCorner.x, 0, 4);
          d.scrapeCooldown = 0.11;
        }
      }
    }
  }

  _getSkyColors() {
    const currentFloor = this.cameraY / BLOCK_HEIGHT;
    for (let i = 0; i < SKY_KEYFRAMES.length - 1; i += 1) {
      const a = SKY_KEYFRAMES[i];
      const b = SKY_KEYFRAMES[i + 1];
      if (currentFloor <= b.floor) {
        const t = (currentFloor - a.floor) / (b.floor - a.floor);
        return {
          top: lerpColor(a.top, b.top, t),
          bottom: lerpColor(a.bottom, b.bottom, t),
        };
      }
    }
    const last = SKY_KEYFRAMES[SKY_KEYFRAMES.length - 1];
    return { top: last.top, bottom: last.bottom };
  }

  render() {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Sky gradient
    const sky = this._getSkyColors();
    const grad = ctx.createLinearGradient(0, 0, 0, this.viewH);
    grad.addColorStop(0, rgbStr(sky.top));
    grad.addColorStop(1, rgbStr(sky.bottom));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // 2. Stars at higher altitude
    const currentFloor = this.cameraY / BLOCK_HEIGHT;
    const starAlpha = clamp((currentFloor - 10) / 18, 0, 0.92);
    if (starAlpha > 0.01) {
      for (const s of this.stars) {
        const twinkle = this.reducedMotion
          ? 0.8
          : 0.55 + 0.45 * Math.sin(this.elapsed * s.speed + s.phase);
        ctx.fillStyle = `rgba(255, 255, 255, ${(starAlpha * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x * this.viewW, s.y * this.viewH * 0.85, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Crescent moon in stratosphere
    const spaceAlpha = clamp((currentFloor - 26) / 14, 0, 1);
    if (spaceAlpha > 0.01) {
      const moonX = this.viewW * 0.82;
      const moonY = this.viewH * 0.19;
      ctx.save();
      ctx.globalAlpha = spaceAlpha * 0.85;
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgbStr(sky.top);
      ctx.beginPath();
      ctx.arc(moonX - 7, moonY - 4, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. World-space camera transform
    const anchorScreenY = this.viewH * 0.78;
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0 && !this.reducedMotion) {
      const mag = (this.shakeTime / 0.28) * this.shakeIntensity;
      shakeX = (Math.random() - 0.5) * 2 * mag;
      shakeY = (Math.random() - 0.5) * 2 * mag;
    }

    ctx.save();
    ctx.translate(this.viewW * 0.5 + shakeX, anchorScreenY + shakeY);
    ctx.scale(this.scale, this.scale);
    const camOffset = this.cameraY;

    // 5. Distant painted Mediterranean hillside town
    const townParallax = camOffset * 0.32;
    if (townParallax < 360) {
      const townFade = clamp(1 - townParallax / 350, 0, 1);
      ctx.save();
      ctx.globalAlpha = townFade;
      this._drawHillsideTown(ctx, townParallax);
      ctx.restore();
    }

    // 6. Sunlit multi-puff painted clouds
    const cloudFade = clamp(1 - (currentFloor - 18) / 18, 0, 1);
    if (cloudFade > 0.01) {
      for (const cloud of this.clouds) {
        const cy = -(cloud.yOffset - camOffset * 0.52);
        if (cy < -520 || cy > 260) continue;
        this._drawPaintedCloud(ctx, cloud.x, cy, cloud.w, cloud.h, cloud.alpha * cloudFade);
      }
    }

    // 7. Warm earthen cobblestone courtyard ground + olive bushes
    const groundY = camOffset;
    if (groundY < 450) {
      const groundGrad = ctx.createLinearGradient(0, groundY, 0, groundY + 260);
      groundGrad.addColorStop(0, '#d8be98');
      groundGrad.addColorStop(0.25, '#c2a27d');
      groundGrad.addColorStop(1, '#7c6248');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(-520, groundY, 1040, 320);

      // Soft horizon line
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-520, groundY);
      ctx.lineTo(520, groundY);
      ctx.stroke();

      // Stone plinth beneath base floor
      const pedHalfW = BLOCK_WIDTH * 0.5 + 16;
      ctx.fillStyle = '#a8937c';
      ctx.fillRect(-pedHalfW, groundY, pedHalfW * 2, 10);
      ctx.strokeRect(-pedHalfW, groundY, pedHalfW * 2, 10);

      // Cozy bushes framing the tower base
      this._drawBushCluster(ctx, -BLOCK_WIDTH * 0.5 - 30, groundY, 1);
      this._drawBushCluster(ctx, BLOCK_WIDTH * 0.5 + 30, groundY, -1);
    }

    // 8. Personal best horizon marker
    if (this.bestScore > 0) {
      const bestWorldY = (this.bestScore + 1) * BLOCK_HEIGHT;
      const bestScreenY = -(bestWorldY - camOffset);
      if (bestScreenY > -this.viewH / this.scale && bestScreenY < this.viewH / this.scale) {
        ctx.save();
        ctx.strokeStyle = 'rgba(61, 43, 36, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(-200, bestScreenY);
        ctx.lineTo(200, bestScreenY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(45, 31, 24, 0.78)';
        this._drawRoundedPill(ctx, 134, bestScreenY - 16, 58, 15, 7);
        ctx.fill();
        ctx.fillStyle = '#f5d17a';
        ctx.font = '800 9px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`BEST ${this.bestScore}`, 163, bestScreenY - 5);
        ctx.restore();
      }
    }

    // 9. Placed tower blocks
    const minVisibleWorldY = camOffset - (this.viewH * 0.4) / this.scale - BLOCK_HEIGHT * 2;
    const maxVisibleWorldY = camOffset + (this.viewH * 0.9) / this.scale + BLOCK_HEIGHT * 2;

    for (let i = 0; i < this.blocks.length; i += 1) {
      const block = this.blocks[i];
      if (block.y < minVisibleWorldY || block.y > maxVisibleWorldY) continue;
      const swayX = this._getBlockSway(i);
      const screenBottomY = -(block.y - camOffset);
      const wobbleAngle =
        block.wobbleAmp && Math.abs(block.wobbleAmp) > 0.001
          ? block.wobbleAmp * Math.sin(block.wobbleTime || 0)
          : 0;

      if (Math.abs(wobbleAngle) > 0.0005) {
        ctx.save();
        ctx.translate(block.x + swayX, screenBottomY);
        ctx.rotate(wobbleAngle);
        this._drawBlock(
          ctx,
          0,
          0,
          block.w,
          BLOCK_HEIGHT,
          block.hue,
          block.perfectFlash || 0,
          block.floor
        );
        ctx.restore();
      } else {
        this._drawBlock(
          ctx,
          block.x + swayX,
          screenBottomY,
          block.w,
          BLOCK_HEIGHT,
          block.hue,
          block.perfectFlash || 0,
          block.floor
        );
      }
    }

    // 10. Falling debris
    for (const d of this.debris) {
      const screenBottomY = -(d.y - camOffset);
      ctx.save();
      ctx.globalAlpha = clamp(d.alpha, 0, 1);
      ctx.translate(d.x, screenBottomY - d.h * 0.5);
      ctx.rotate(d.angle);
      this._drawBlock(ctx, 0, d.h * 0.5, d.w, d.h, d.hue, 0, d.floor ?? -1);
      ctx.restore();
    }

    // 11. Falling block (between crane release and landing)
    if (this.fallingBlock) {
      const fb = this.fallingBlock;
      const screenBottomY = -(fb.y - camOffset);
      ctx.save();
      ctx.translate(fb.x, screenBottomY - fb.h * 0.5);
      ctx.rotate(fb.angle);
      this._drawBlock(ctx, 0, fb.h * 0.5, fb.w, fb.h, fb.hue, 0, fb.floor);
      ctx.restore();
    }

    // 12. Overhead crane, swinging cable, jaws, & hanging block
    this._drawCraneAndPayload(ctx, camOffset);

    // 13. Wrecking ball sweep
    if (this.wrecking) {
      this._drawWreckingBall(ctx, camOffset);
    }

    // 14. Seam glow rings
    for (const r of this.rings) {
      const p = r.life / r.maxLife;
      const expand = p * 26;
      const screenBottomY = -(r.y - camOffset);
      ctx.save();
      ctx.strokeStyle = r.isGold
        ? `rgba(253, 224, 71, ${(1 - p).toFixed(3)})`
        : `rgba(255, 255, 255, ${((1 - p) * 0.9).toFixed(3)})`;
      ctx.lineWidth = r.isGold ? 3 : 2;
      ctx.strokeRect(
        r.x - r.w * 0.5 - expand * 0.5,
        screenBottomY - BLOCK_HEIGHT - expand * 0.15,
        r.w + expand,
        BLOCK_HEIGHT + expand * 0.3
      );
      ctx.restore();
    }

    // 15. Sparkle / rubble particles
    for (const p of this.particles) {
      const alpha = 1 - p.life / p.maxLife;
      const py = -(p.y - camOffset);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size * 0.5, py - p.size * 0.5, p.size, p.size);
      ctx.restore();
    }

    // 16. Floating feedback popups
    for (const pop of this.popups) {
      const t = pop.life / pop.maxLife;
      const alpha = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
      const py = -(pop.y - camOffset);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.font = '800 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.fillText(pop.text, pop.x, py + 1.5);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, py);
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }

  _drawHillsideTown(ctx, parallax) {
    // Rolling warm golden hills
    ctx.fillStyle = '#d3b58c';
    ctx.beginPath();
    ctx.moveTo(-520, parallax + 40);
    ctx.quadraticCurveTo(-220, parallax - 72, -30, parallax - 18);
    ctx.quadraticCurveTo(180, parallax - 95, 520, parallax - 24);
    ctx.lineTo(520, parallax + 260);
    ctx.lineTo(-520, parallax + 260);
    ctx.closePath();
    ctx.fill();

    // Closer olive hill ridge
    ctx.fillStyle = '#b4ab7c';
    ctx.beginPath();
    ctx.moveTo(-520, parallax + 20);
    ctx.quadraticCurveTo(-180, parallax - 46, 20, parallax - 8);
    ctx.quadraticCurveTo(220, parallax - 58, 520, parallax - 6);
    ctx.lineTo(520, parallax + 260);
    ctx.lineTo(-520, parallax + 260);
    ctx.closePath();
    ctx.fill();

    // Distant village houses with terracotta pitched roofs
    for (const h of this.villageHouses) {
      const baseY = parallax;
      const topY = baseY - h.h;
      ctx.fillStyle = h.wall;
      ctx.strokeStyle = 'rgba(61, 43, 36, 0.48)';
      ctx.lineWidth = 1;
      ctx.fillRect(h.x, topY, h.w, h.h);
      ctx.strokeRect(h.x, topY, h.w, h.h);

      // Pitched terracotta roof
      ctx.fillStyle = h.roof;
      ctx.beginPath();
      ctx.moveTo(h.x - 3, topY + 2);
      ctx.lineTo(h.x + h.w * 0.5, topY - 10);
      ctx.lineTo(h.x + h.w + 3, topY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny glowing windows
      ctx.fillStyle = 'rgba(255, 224, 140, 0.7)';
      const cols = Math.max(1, Math.floor((h.w - 8) / 10));
      for (let c = 0; c < cols; c += 1) {
        ctx.fillRect(h.x + 5 + c * 9, topY + 8, 5, 7);
      }

      if (h.hasCypress) {
        ctx.fillStyle = '#6f8557';
        ctx.beginPath();
        ctx.ellipse(h.x - 4, baseY - 14, 4.5, 14, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _drawPaintedCloud(ctx, x, y, w, h, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    // Soft warm apricot underside
    ctx.fillStyle = '#ecc098';
    ctx.beginPath();
    ctx.ellipse(x, y + h * 0.16, w * 0.48, h * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sunlit cream puffs on top
    ctx.fillStyle = '#fff5de';
    ctx.beginPath();
    ctx.ellipse(x - w * 0.24, y, w * 0.26, h * 0.4, 0, 0, Math.PI * 2);
    ctx.ellipse(x, y - h * 0.18, w * 0.3, h * 0.5, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.25, y + h * 0.02, w * 0.24, h * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawBushCluster(ctx, x, groundY, dir) {
    ctx.save();
    ctx.fillStyle = '#678052';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, groundY - 4, 13, Math.PI, 0);
    ctx.arc(x + dir * 16, groundY - 2, 10, Math.PI, 0);
    ctx.arc(x - dir * 12, groundY - 2, 9, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8aa86d';
    ctx.beginPath();
    ctx.arc(x - 2, groundY - 9, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawCraneAndPayload(ctx, camOffset) {
    const pivotScreenY = -(this.pivotY - camOffset);
    let retract = 0;
    if (this.wrecking) {
      retract = Math.sin(Math.min(this.wrecking.progress * 2, 1) * Math.PI * 0.5) * 65;
    }

    ctx.save();

    // 1. Full Yellow Industrial Lattice Truss Jib extending from right edge
    const jibTopY = pivotScreenY - 24;
    const jibBottomY = pivotScreenY - 6;
    const jibLeftX = -155;
    const jibRightX = 480;

    // Tension tie cables above jib
    ctx.strokeStyle = '#5c4b40';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(jibRightX - 80, jibTopY - 46);
    ctx.lineTo(jibLeftX + 18, jibTopY);
    ctx.moveTo(jibRightX - 80, jibTopY - 46);
    ctx.lineTo(80, jibTopY);
    ctx.stroke();

    // Jib truss background shadow fill
    ctx.fillStyle = 'rgba(200, 135, 36, 0.22)';
    ctx.fillRect(jibLeftX, jibTopY, jibRightX - jibLeftX, jibBottomY - jibTopY);

    // Diagonal lattice struts
    ctx.strokeStyle = '#d4952b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    const bayW = 22;
    for (let x = jibLeftX + 8; x < jibRightX - bayW; x += bayW) {
      ctx.moveTo(x, jibBottomY);
      ctx.lineTo(x + bayW * 0.5, jibTopY);
      ctx.lineTo(x + bayW, jibBottomY);
    }
    ctx.stroke();

    // Main yellow jib chords with ink outline
    ctx.fillStyle = '#eab042';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1.5;
    ctx.fillRect(jibLeftX, jibTopY - 3, jibRightX - jibLeftX, 5);
    ctx.strokeRect(jibLeftX, jibTopY - 3, jibRightX - jibLeftX, 5);
    ctx.fillRect(jibLeftX - 4, jibBottomY - 2, jibRightX - jibLeftX + 4, 6);
    ctx.strokeRect(jibLeftX - 4, jibBottomY - 2, jibRightX - jibLeftX + 4, 6);

    // Trolley carriage at center
    ctx.fillStyle = '#73655a';
    ctx.fillRect(-18, jibBottomY - 2, 36, 10);
    ctx.strokeRect(-18, jibBottomY - 2, 36, 10);

    // 2. Twin taut hoist cables -> hazard pulley block -> spreader jaws
    const isHolding = this.phase === 'swinging' && Boolean(this.activeBlock);
    const angle = isHolding ? this.swingAngle : this.swingAngle * 0.25;
    const cableLen = Math.max(44, CABLE_LENGTH - retract);
    const hookX = Math.sin(angle) * cableLen;
    const hookScreenY = pivotScreenY + Math.cos(angle) * cableLen;

    ctx.strokeStyle = '#4a3d35';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-5, pivotScreenY);
    ctx.lineTo(hookX - 3, hookScreenY - 12);
    ctx.moveTo(5, pivotScreenY);
    ctx.lineTo(hookX + 3, hookScreenY - 12);
    ctx.stroke();

    // Hazard-striped pulley block & curved hook
    ctx.save();
    ctx.translate(hookX, hookScreenY - 14);
    ctx.rotate(-angle * 0.45);
    ctx.fillStyle = '#eab042';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-9, -8, 18, 16);
    ctx.strokeRect(-9, -8, 18, 16);
    // Hazard stripes
    ctx.fillStyle = INK_COLOR;
    ctx.fillRect(-6, -4, 12, 3);
    ctx.fillRect(-6, 2, 12, 3);
    // Iron hook ring
    ctx.strokeStyle = '#5a5049';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 12, 5, Math.PI * 0.2, Math.PI * 1.6);
    ctx.stroke();
    ctx.restore();

    // Spreader cables & articulated jaws
    const gripHalfW = (isHolding && this.activeBlock ? this.activeBlock.w : BLOCK_WIDTH) * 0.5;
    const jawSpread = isHolding ? 0 : 12;
    const jawTopY = hookScreenY + 2;
    const jawTipY = hookScreenY + HOOK_HEIGHT + (isHolding ? 20 : 6);

    ctx.save();
    ctx.strokeStyle = '#4a3d35';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hookX, jawTopY);
    ctx.lineTo(hookX - gripHalfW - jawSpread, jawTipY - 16);
    ctx.moveTo(hookX, jawTopY);
    ctx.lineTo(hookX + gripHalfW + jawSpread, jawTipY - 16);
    ctx.stroke();

    // Chunky iron clamping jaws
    ctx.fillStyle = '#787069';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1.6;

    // Left clamp
    ctx.save();
    ctx.translate(hookX - gripHalfW - 4 - jawSpread, jawTipY - 18);
    ctx.rotate(-angle * 0.35 - (isHolding ? 0 : 0.28));
    ctx.fillRect(-6, 0, 8, 22);
    ctx.strokeRect(-6, 0, 8, 22);
    ctx.restore();

    // Right clamp
    ctx.save();
    ctx.translate(hookX + gripHalfW - 2 + jawSpread, jawTipY - 18);
    ctx.rotate(-angle * 0.35 + (isHolding ? 0 : 0.28));
    ctx.fillRect(0, 0, 8, 22);
    ctx.strokeRect(0, 0, 8, 22);
    ctx.restore();
    ctx.restore();

    // 3. Hanging payload block
    if (isHolding && this.activeBlock) {
      const b = this.activeBlock;
      const pose = this._getHangingPose(this.swingAngle);
      const blockScreenBottomY = -(pose.blockBottomY - camOffset);
      ctx.save();
      if (this.state === 'title') {
        ctx.globalAlpha = 0.94;
      }
      ctx.translate(pose.hookX, blockScreenBottomY - b.h * 0.5);
      ctx.rotate(pose.blockAngle);
      this._drawBlock(ctx, 0, b.h * 0.5, b.w, b.h, b.hue, 0, b.floor, true);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawWreckingBall(ctx, camOffset) {
    const w = this.wrecking;
    const targetBlock = this.blocks[Math.min(w.targetIndex, this.blocks.length - 1)];
    if (!targetBlock) return;

    const targetCenterY = targetBlock.y + BLOCK_HEIGHT * 0.5;
    const targetVisualX = targetBlock.x + this._getBlockSway(Math.min(w.targetIndex, this.blocks.length - 1));
    const anchorX = w.side * 90;
    const anchorY = targetCenterY + 210;

    // Sweep angle: comes from outside (side * 1.15 rad), hits center (~0.38 rad), follows through then retracts
    const p = clamp(w.progress, 0, 1);
    let sweepAngle;
    if (p < 0.52) {
      const t = p / 0.52;
      const eased = t * t;
      sweepAngle = lerp(w.side * 1.18, -w.side * 0.35, eased);
    } else {
      const t = (p - 0.52) / 0.48;
      sweepAngle = lerp(-w.side * 0.35, w.side * 1.25, t);
    }

    const chainLen = 228;
    const ballX = anchorX + Math.sin(sweepAngle) * chainLen - w.side * (anchorX - targetVisualX) * 0.25;
    const ballY = anchorY - Math.cos(sweepAngle) * chainLen;

    const anchorScreenY = -(anchorY - camOffset);
    const ballScreenY = -(ballY - camOffset);

    ctx.save();
    // Heavy chain links
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorScreenY);
    ctx.lineTo(ballX, ballScreenY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Iron wrecking ball
    const ballGrad = ctx.createRadialGradient(ballX - 7, ballScreenY - 7, 3, ballX, ballScreenY, 24);
    ballGrad.addColorStop(0, '#94a3b8');
    ballGrad.addColorStop(0.55, '#334155');
    ballGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(ballX, ballScreenY, 22, 0, Math.PI * 2);
    ctx.fill();

    // Caution ring highlight
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ballX, ballScreenY, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawBlock(ctx, centerX, bottomY, width, height, _hue, flash, floor, isHanging = false) {
    const left = centerX - width * 0.5;
    const top = bottomY - height;
    const pal = FACADE_PALETTE[(floor >= 0 ? floor : 0) % FACADE_PALETTE.length];
    const sideW = Math.min(18, width * 0.17);
    const frontW = width - sideW;

    ctx.save();

    // 1. Main front facade + 2.5D shaded right return
    ctx.fillStyle = pal.face;
    ctx.fillRect(left, top + BEVEL_H, frontW, height - BEVEL_H);
    ctx.fillStyle = pal.side;
    ctx.fillRect(left + frontW, top + BEVEL_H, sideW, height - BEVEL_H);

    // Subtle sunlit plaster highlight strip on left edge
    ctx.fillStyle = pal.light;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(left + 1, top + BEVEL_H + 1, 5, height - BEVEL_H - 2);
    ctx.globalAlpha = 1;

    // Subtle exposed-brick patch on alternating floors
    if (floor >= 0 && floor % 2 === 1 && frontW > 70) {
      ctx.fillStyle = 'rgba(165, 86, 62, 0.45)';
      ctx.fillRect(left + frontW - 14, bottomY - 12, 6, 3);
      ctx.fillRect(left + frontW - 10, bottomY - 8, 6, 3);
      ctx.fillRect(left + frontW - 16, bottomY - 5, 6, 3);
    }

    // 2. Top cornice trim (or scalloped terracotta roof tiles while hanging!)
    if (isHanging) {
      ctx.fillStyle = '#c86848';
      ctx.fillRect(left - 2, top - 1, width + 4, BEVEL_H + 2);
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 1.2;
      for (let tx = left; tx < left + width - 4; tx += 9) {
        ctx.beginPath();
        ctx.moveTo(tx, top - 1);
        ctx.lineTo(tx, top + BEVEL_H + 1);
        ctx.stroke();
      }
      ctx.strokeRect(left - 2, top - 1, width + 4, BEVEL_H + 2);
    } else {
      ctx.fillStyle = pal.trim;
      ctx.fillRect(left - 2, top, width + 4, BEVEL_H);
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(left - 2, top, width + 4, BEVEL_H);
    }

    // 3. Hand-drawn outer ink border & vertical corner crease
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(left, top + BEVEL_H, width, height - BEVEL_H);
    ctx.beginPath();
    ctx.moveTo(left + frontW, top + BEVEL_H);
    ctx.lineTo(left + frontW, bottomY);
    ctx.stroke();

    // 4. Floor details (lobby door, awning, windows, shutters, balconies, flowerboxes)
    if (floor === 0) {
      // Wooden paneled front door
      const doorX = left + 18;
      const doorW = 16;
      const doorH = 24;
      ctx.fillStyle = '#8b6243';
      ctx.fillRect(doorX, bottomY - doorH, doorW, doorH);
      ctx.strokeRect(doorX, bottomY - doorH, doorW, doorH);
      ctx.fillStyle = '#e6c58a';
      ctx.fillRect(doorX + 3, bottomY - doorH + 4, 10, 8);

      // Green-and-cream striped shop awning over door
      this._drawAwning(ctx, doorX - 6, bottomY - doorH - 6, doorW + 12, 8, pal.awning);

      // Warm barred lobby window
      this._drawMullionWindow(ctx, left + frontW - 30, top + BEVEL_H + 9, 18, 17, false, null);
      // Small side window
      if (sideW >= 12) {
        this._drawMullionWindow(ctx, left + frontW + 4, top + BEVEL_H + 10, Math.max(6, sideW - 8), 15, true, null);
      }
    } else if (floor > 0 && frontW >= 54) {
      const winW = 18;
      const winH = 19;
      const winY = top + BEVEL_H + 8;
      const x1 = left + frontW * 0.27 - winW * 0.5;
      const x2 = left + frontW * 0.72 - winW * 0.5;

      const style = floor % 4;
      // Left window
      this._drawMullionWindow(ctx, x1, winY, winW, winH, floor % 5 === 0, style === 1 ? pal.shutter : null);
      // Right window
      this._drawMullionWindow(ctx, x2, winY, winW, winH, (floor + 2) % 5 === 0, style === 3 ? pal.shutter : null);

      // Side window
      if (sideW >= 13) {
        this._drawMullionWindow(ctx, left + frontW + 4, winY + 1, sideW - 8, 16, true, null);
      }

      // Per-floor storybook charm
      if (style === 1) {
        this._drawAwning(ctx, x1 - 4, winY - 5, winW + 8, 7, pal.awning);
      } else if (style === 2) {
        this._drawBalcony(ctx, x1 - 4, winY + winH - 7, winW + 8, 9);
        this._drawFlowerbox(ctx, x2 - 1, winY + winH - 1, winW + 2);
      } else if (style === 3) {
        this._drawFlowerbox(ctx, x1 - 1, winY + winH - 1, winW + 2);
        this._drawBalcony(ctx, x2 - 4, winY + winH - 7, winW + 8, 9);
      } else {
        this._drawFlowerbox(ctx, x2 - 1, winY + winH - 1, winW + 2);
      }

      // Trailing corner ivy on every 3rd floor
      if (floor % 3 === 0) {
        this._drawIvy(ctx, left + (floor % 6 === 0 ? 1 : frontW - 2), top + BEVEL_H, floor % 6 === 0 ? 1 : -1);
      }
    }

    // Perfect placement warm golden flash
    if (flash > 0.01) {
      ctx.fillStyle = `rgba(255, 245, 200, ${(flash * 0.6).toFixed(3)})`;
      ctx.fillRect(left, top, width, height);
    }

    ctx.restore();
  }

  _drawMullionWindow(ctx, x, y, w, h, dim, shutterColor) {
    // Shutters flanking window
    if (shutterColor) {
      ctx.fillStyle = shutterColor;
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 1;
      ctx.fillRect(x - 6, y, 5, h);
      ctx.strokeRect(x - 6, y, 5, h);
      ctx.fillRect(x + w + 1, y, 5, h);
      ctx.strokeRect(x + w + 1, y, 5, h);
    }

    // Glowing glass or cool dusk glass
    if (dim) {
      ctx.fillStyle = '#5c6670';
    } else {
      const wg = ctx.createLinearGradient(x, y, x, y + h);
      wg.addColorStop(0, '#ffe89c');
      wg.addColorStop(1, '#e8a84a');
      ctx.fillStyle = wg;
    }
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1.2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    // Cross mullions
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y);
    ctx.lineTo(x + w * 0.5, y + h);
    if (h >= 16) {
      ctx.moveTo(x, y + h * 0.5);
      ctx.lineTo(x + w, y + h * 0.5);
    }
    ctx.stroke();

    // Window sill
    ctx.fillStyle = '#efe2cb';
    ctx.fillRect(x - 1.5, y + h - 1, w + 3, 2.5);
  }

  _drawAwning(ctx, x, y, w, h, stripeColor) {
    ctx.save();
    ctx.fillStyle = '#f8f0df';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = stripeColor;
    for (let sx = x; sx < x + w; sx += 7) {
      ctx.fillRect(sx, y, Math.min(3.5, x + w - sx), h);
    }
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  _drawBalcony(ctx, x, y, w, h) {
    ctx.save();
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(x, y, w, h);
    for (let bx = x + 4; bx < x + w; bx += 4) {
      ctx.beginPath();
      ctx.moveTo(bx, y);
      ctx.lineTo(bx, y + h);
      ctx.stroke();
    }
    // Tiny terracotta pot peeking over rail
    ctx.fillStyle = '#c46c4e';
    ctx.fillRect(x + 3, y - 3, 5, 4);
    ctx.fillStyle = '#6c9157';
    ctx.beginPath();
    ctx.arc(x + 5.5, y - 5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawFlowerbox(ctx, x, y, w) {
    ctx.save();
    ctx.fillStyle = '#9c5a40';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, w, 4.5);
    ctx.strokeRect(x, y, w, 4.5);
    // Tiny foliage & blooms
    ctx.fillStyle = '#5f8a4e';
    for (let fx = x + 3; fx < x + w - 2; fx += 5) {
      ctx.beginPath();
      ctx.arc(fx, y - 1, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e86d6d';
    ctx.fillRect(x + 4, y - 2.5, 2.2, 2.2);
    ctx.fillRect(x + w - 7, y - 2.5, 2.2, 2.2);
    ctx.restore();
  }

  _drawIvy(ctx, x, y, dir) {
    ctx.save();
    ctx.fillStyle = '#5f834b';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 0.8;
    const blobs = [
      { dx: 0, dy: 2, r: 4 },
      { dx: dir * 6, dy: 5, r: 3.5 },
      { dx: dir * 11, dy: 3, r: 3 },
      { dx: dir * 3, dy: 11, r: 3.2 },
      { dx: dir * 7, dy: 16, r: 2.5 },
    ];
    for (const b of blobs) {
      ctx.beginPath();
      ctx.arc(x + b.dx, y + b.dy, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawRoundedPill(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arcTo(x + w, y, x + w, y + radius, radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
    ctx.lineTo(x + radius, y + h);
    ctx.arcTo(x, y + h, x, y + h - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.closePath();
  }
}
