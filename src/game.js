const WORLD_WIDTH = 420;
const BLOCK_WIDTH = 120;
const BLOCK_HEIGHT = 42;
const BEVEL_H = 7;
const HOOK_HEIGHT = 14;
const CABLE_LENGTH = 136;
const PIVOT_ABOVE_TOP = 230;
const MAX_LIVES = 3;
const PERFECT_TOLERANCE = 10;
const LAND_TOLERANCE = BLOCK_WIDTH * 0.5;
const PRECARIOUS_THRESHOLD = BLOCK_WIDTH * 0.34;
const GRAVITY = 1550;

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
      yOffset: 75 + i * 74 + Math.random() * 24,
      w: 70 + Math.random() * 75,
      h: 20 + Math.random() * 12,
      vx: (i % 2 === 0 ? 1 : -1) * (5 + Math.random() * 8),
      alpha: 0.16 + Math.random() * 0.14,
    });
  }
  return clouds;
}

function makeCitySilhouette() {
  const buildings = [];
  let cursor = -320;
  let idx = 0;
  while (cursor < 320) {
    const w = 24 + ((idx * 17) % 28);
    const h = 48 + ((idx * 37) % 92);
    buildings.push({ x: cursor, w, h });
    cursor += w + 4;
    idx += 1;
  }
  return buildings;
}

const SKY_KEYFRAMES = [
  { floor: 0, top: [30, 60, 114], bottom: [255, 160, 122] },   // Dawn
  { floor: 10, top: [74, 34, 98], bottom: [255, 107, 107] },   // Golden Hour
  { floor: 22, top: [19, 24, 66], bottom: [88, 55, 140] },     // Twilight
  { floor: 36, top: [5, 8, 22], bottom: [16, 36, 72] },        // Stratosphere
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
    this.cityBuildings = makeCitySilhouette();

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

  // Logarithmic speed curve: approachable through floor 10, brisk and tough toward 20+.
  getSwingSpeed(floor) {
    return 1.45 + 1.15 * Math.log(1 + floor * 0.55);
  }

  getSwingMaxAngle(floor) {
    return Math.min(1.02, 0.74 + 0.14 * Math.log(1 + floor * 0.25));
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
    const speed = isPreview ? 1.35 : this.getSwingSpeed(floor - 1);
    const maxAngle = isPreview ? 0.55 : this.getSwingMaxAngle(floor - 1);

    this.swingAngle = Math.sin(this.swingPhase) * maxAngle;
    this.activeBlock = {
      w: BLOCK_WIDTH,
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
    this._spawnSparkles(topX, top.y + BLOCK_HEIGHT, BLOCK_WIDTH, 22, true);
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

    // 1. Miss (> 50% overhanging or complete air miss)
    if (Math.abs(dx) > LAND_TOLERANCE) {
      const dir = Math.sign(dx || 1);
      const isEdgeTip = Math.abs(dx) < BLOCK_WIDTH;
      const pivotY = this.blocks.length * BLOCK_HEIGHT;

      if (isEdgeTip) {
        const pivotX = topSurfaceX + dir * (BLOCK_WIDTH * 0.5);
        const rx0 = dir * Math.max(4, Math.abs(fb.x - pivotX));
        const ry0 = fb.h * 0.5;
        const iNorm = (fb.w * fb.w + fb.h * fb.h) / 12 + rx0 * rx0 + ry0 * ry0;
        const overhangFrac = clamp(
          (Math.abs(dx) - BLOCK_WIDTH * 0.5) / (BLOCK_WIDTH * 0.5),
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
    const isPrecarious = !isPerfect && Math.abs(dx) > PRECARIOUS_THRESHOLD;
    const landedX = isPerfect ? top.x : top.x + dx;

    if (isPerfect) {
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.swayAmplitude = Math.max(0, this.swayAmplitude - 2.5);
    } else {
      this.combo = 0;
      if (this.blocks.length >= 4) {
        this.swayAmplitude = Math.min(14, this.swayAmplitude + Math.abs(dx) * 0.08);
      }
    }

    const wobbleRatio = isPrecarious
      ? clamp((Math.abs(dx) - PRECARIOUS_THRESHOLD) / (LAND_TOLERANCE - PRECARIOUS_THRESHOLD), 0, 1)
      : 0;
    const placed = {
      x: landedX,
      y: this.blocks.length * BLOCK_HEIGHT,
      w: BLOCK_WIDTH,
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
      this._spawnRing(placedVisualX, placed.y, BLOCK_WIDTH, this.combo >= 3);
      this._spawnSparkles(placedVisualX, placed.y, BLOCK_WIDTH, 14, this.combo >= 3);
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

  _spawnRubble(x, y, w, hue) {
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
        color: i % 3 === 0 ? '#e2e8f0' : hslColor(hue, 70, 56),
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
      this.swayPhase += dt * 1.65;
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

          this._spawnRing(visualX, removed.y, BLOCK_WIDTH * 1.15, true);
          this._spawnRubble(visualX, removed.y, BLOCK_WIDTH, removed.hue);
          this._spawnPopup(visualX, removed.y + BLOCK_HEIGHT + 24, 'SMASHED!', '#fde047');

          if (!this.reducedMotion) {
            this.shakeTime = 0.3;
            this.shakeIntensity = 9;
          }

          this.combo = 0;
          this.score = this.blocks.length - 1;
          this.swayAmplitude = Math.max(0, this.swayAmplitude - Math.abs(removed.offsetFromPrev || 0) * 0.08);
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

          const support = this.blocks[Math.min(d.supportIdx, this.blocks.length - 1)];
          const supportX = support
            ? support.x + this._getBlockSway(Math.min(d.supportIdx, this.blocks.length - 1))
            : 0;
          const livePivotX = supportX + d.dir * (BLOCK_WIDTH * 0.5);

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

    // 5. Distant city silhouette
    const cityParallax = camOffset * 0.35;
    if (cityParallax < 360) {
      const cityAlpha = clamp(1 - cityParallax / 340, 0, 0.24);
      ctx.fillStyle = `rgba(15, 23, 42, ${cityAlpha.toFixed(3)})`;
      for (const b of this.cityBuildings) {
        const screenTopY = -(b.h - cityParallax);
        ctx.fillRect(b.x, screenTopY, b.w, b.h + 260);
      }
    }

    // 6. Drifting clouds
    const cloudFade = clamp(1 - (currentFloor - 14) / 18, 0, 1);
    if (cloudFade > 0.01) {
      for (const cloud of this.clouds) {
        const cy = -(cloud.yOffset - camOffset * 0.55);
        if (cy < -520 || cy > 260) continue;
        ctx.fillStyle = `rgba(255, 255, 255, ${(cloud.alpha * cloudFade).toFixed(3)})`;
        this._drawRoundedPill(ctx, cloud.x - cloud.w * 0.5, cy, cloud.w, cloud.h, cloud.h * 0.5);
        ctx.fill();
      }
    }

    // 7. Ground foundation pedestal
    const groundY = camOffset;
    if (groundY < 450) {
      const pedGrad = ctx.createLinearGradient(0, groundY, 0, groundY + 260);
      pedGrad.addColorStop(0, '#1e293b');
      pedGrad.addColorStop(1, '#090d16');
      ctx.fillStyle = pedGrad;
      ctx.fillRect(-BLOCK_WIDTH * 0.5 - 24, groundY, BLOCK_WIDTH + 48, 280);

      // Subtle concrete curb
      ctx.fillStyle = '#475569';
      ctx.fillRect(-BLOCK_WIDTH * 0.5 - 28, groundY, BLOCK_WIDTH + 56, 6);
    }

    // 8. Personal best horizon marker
    if (this.bestScore > 0) {
      const bestWorldY = (this.bestScore + 1) * BLOCK_HEIGHT;
      const bestScreenY = -(bestWorldY - camOffset);
      if (bestScreenY > -this.viewH / this.scale && bestScreenY < this.viewH / this.scale) {
        ctx.save();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(-210, bestScreenY);
        ctx.lineTo(210, bestScreenY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(253, 224, 71, 0.9)';
        ctx.font = '700 10px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`BEST ${this.bestScore}`, 190, bestScreenY - 5);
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

  _drawCraneAndPayload(ctx, camOffset) {
    const pivotScreenY = -(this.pivotY - camOffset);

    // Retract hook slightly during wrecking animation or dropping
    let retract = 0;
    if (this.wrecking) {
      retract = Math.sin(Math.min(this.wrecking.progress * 2, 1) * Math.PI * 0.5) * 65;
    }

    // Crane overhead steel trolley / beam
    const beamY = pivotScreenY - 12;
    ctx.save();
    ctx.fillStyle = '#334155';
    ctx.fillRect(-34, beamY - 6, 68, 12);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-20, beamY - 3, 40, 6);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, pivotScreenY, 5, 0, Math.PI * 2);
    ctx.fill();

    // Determine cable angle & hook position
    const isHolding = this.phase === 'swinging' && Boolean(this.activeBlock);
    const angle = isHolding ? this.swingAngle : this.swingAngle * 0.25;
    const cableLen = Math.max(44, CABLE_LENGTH - retract);
    const hookX = Math.sin(angle) * cableLen;
    const hookScreenY = pivotScreenY + Math.cos(angle) * cableLen;

    // Steel cable
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, pivotScreenY);
    ctx.lineTo(hookX, hookScreenY);
    ctx.stroke();

    // Hook housing & clamping jaws
    ctx.save();
    ctx.translate(hookX, hookScreenY);
    ctx.rotate(-angle * 0.5);

    ctx.fillStyle = '#eab308';
    ctx.fillRect(-12, -2, 24, 10);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-8, 1, 16, 4);

    // Animated left/right jaws
    const jawSpread = isHolding ? 0 : 0.45;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';

    ctx.save();
    ctx.translate(-10, 8);
    ctx.rotate(-jawSpread);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-4, HOOK_HEIGHT - 4);
    ctx.lineTo(3, HOOK_HEIGHT);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(10, 8);
    ctx.rotate(jawSpread);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(4, HOOK_HEIGHT - 4);
    ctx.lineTo(-3, HOOK_HEIGHT);
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Hanging payload block
    if (isHolding && this.activeBlock) {
      const b = this.activeBlock;
      const pose = this._getHangingPose(this.swingAngle);
      const blockScreenBottomY = -(pose.blockBottomY - camOffset);
      ctx.save();
      if (this.state === 'title') {
        ctx.globalAlpha = 0.9;
      }
      ctx.translate(pose.hookX, blockScreenBottomY - b.h * 0.5);
      ctx.rotate(pose.blockAngle);
      this._drawBlock(ctx, 0, b.h * 0.5, b.w, b.h, b.hue, 0, b.floor);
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

  _drawBlock(ctx, centerX, bottomY, width, height, hue, flash, floor) {
    const left = centerX - width * 0.5;
    const top = bottomY - height;

    // Front facade
    const faceGrad = ctx.createLinearGradient(left, top, left + width, bottomY);
    faceGrad.addColorStop(0, hslColor(hue, 72, 54));
    faceGrad.addColorStop(1, hslColor(hue + 14, 68, 40));
    ctx.fillStyle = faceGrad;
    ctx.fillRect(left, top, width, height);

    // Top bevel roof trim
    ctx.fillStyle = hslColor(hue, 82, 70);
    ctx.fillRect(left, top, width, BEVEL_H);

    // Right-side depth shade
    const sideShadeW = Math.min(10, width * 0.16);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(left + width - sideShadeW, top + BEVEL_H, sideShadeW, height - BEVEL_H);

    // Architectural windows
    if (floor === 0) {
      // Ground lobby entrance arch/doors
      ctx.fillStyle = 'rgba(254, 240, 138, 0.75)';
      ctx.fillRect(centerX - 16, bottomY - 22, 13, 20);
      ctx.fillRect(centerX + 3, bottomY - 22, 13, 20);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(left + 10, top + BEVEL_H + 6, 22, 12);
      ctx.fillRect(left + width - 32, top + BEVEL_H + 6, 22, 12);
    } else if (floor > 0 && width >= 48) {
      const cols = 4;
      const winW = 14;
      const winH = 16;
      const gap = 8;
      const totalW = cols * winW + (cols - 1) * gap;
      const startX = centerX - totalW * 0.5;
      const winY = top + BEVEL_H + (height - BEVEL_H - winH) * 0.5;

      for (let i = 0; i < cols; i += 1) {
        const wx = startX + i * (winW + gap);
        const lit = ((floor * 7 + i * 3) % 5) !== 0;
        ctx.fillStyle = lit ? 'rgba(254, 249, 195, 0.55)' : 'rgba(15, 23, 42, 0.28)';
        ctx.fillRect(wx, winY, winW, winH);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.fillRect(wx, winY, winW, 3);
      }
    }

    // Bottom seam hairline
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(left, bottomY - 1.5, width, 1.5);

    // Perfect placement flash
    if (flash > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(flash * 0.55).toFixed(3)})`;
      ctx.fillRect(left, top, width, height);
    }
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
