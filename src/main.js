import { playablesSDK, REWARD_IDS } from './playables-sdk.js';
import { SoundEngine } from './audio.js';
import { SkylineStackGame } from './game.js';

const stage = document.getElementById('stage');
const canvas = document.getElementById('game-canvas');

const hudScore = document.getElementById('hud-score');
const hudBest = document.getElementById('hud-best');
const hudCombo = document.getElementById('hud-combo');
const hudLives = document.getElementById('hud-lives');
const heartIcons = Array.from(hudLives.querySelectorAll('.heart-icon'));

const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');
const btnWreckingBall = document.getElementById('btn-wrecking-ball');

const toastEl = document.getElementById('toast');

const screenTitle = document.getElementById('screen-title');
const screenPause = document.getElementById('screen-pause');
const screenGameover = document.getElementById('screen-gameover');
const screenAdPreview = document.getElementById('screen-ad-preview');

const titleBestWrap = document.getElementById('title-best-wrap');
const titleBest = document.getElementById('title-best');

const finalScore = document.getElementById('final-score');
const finalBest = document.getElementById('final-best');
const finalCombo = document.getElementById('final-combo');
const gameoverNewBest = document.getElementById('gameover-new-best');
const gameoverAdMsg = document.getElementById('gameover-ad-msg');

const btnPlay = document.getElementById('btn-play');
const btnResume = document.getElementById('btn-resume');
const btnRestartPause = document.getElementById('btn-restart-pause');
const btnRevive = document.getElementById('btn-revive');
const btnPlayAgain = document.getElementById('btn-play-again');

const adRewardDesc = document.getElementById('ad-reward-desc');
const adProgressFill = document.getElementById('ad-progress-fill');
const adCountdown = document.getElementById('ad-countdown');
const btnAdSkip = document.getElementById('btn-ad-skip');

const sound = new SoundEngine();
let progress = { bestScore: 0, bestCombo: 0, gamesPlayed: 0 };
let runsSinceAd = 0;
let startingRun = false;
let adInFlight = false;
let toastTimer = null;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  if (toastTimer) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
    toastTimer = null;
  }, 2600);
}

function syncMuteUI() {
  const muted = sound.isMuted();
  btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
  btnMute.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
}

function syncBestUI(bestScore) {
  hudBest.textContent = String(bestScore);
  titleBest.textContent = String(bestScore);
  titleBestWrap.hidden = bestScore <= 0;
}

function syncLivesUI(lives, revived = false) {
  heartIcons.forEach((icon, index) => {
    icon.classList.toggle('lost', index >= lives);
  });
  hudLives.setAttribute('aria-label', `${lives} ${lives === 1 ? 'life' : 'lives'} remaining`);
  if (revived) {
    hudLives.classList.add('revived');
    window.setTimeout(() => hudLives.classList.remove('revived'), 450);
  }
}

function syncPowerupUI() {
  btnWreckingBall.hidden = adInFlight || !game?.canUseWreckingBall();
}

function syncOverlayVisibility(state) {
  screenTitle.hidden = adInFlight || state !== 'title';
  screenPause.hidden = adInFlight || state !== 'paused';
  screenGameover.hidden = adInFlight || state !== 'gameover';

  const activeRun = state === 'playing' || state === 'paused';
  btnPause.hidden = adInFlight || !activeRun;
  btnPause.setAttribute('aria-pressed', state === 'paused' ? 'true' : 'false');
  btnPause.setAttribute('aria-label', state === 'paused' ? 'Resume game' : 'Pause game');
  hudScore.hidden = state === 'title';
  hudLives.hidden = state === 'title';

  if (state !== 'playing') {
    hudCombo.hidden = true;
  }
  syncPowerupUI();
}

let game = null;
game = new SkylineStackGame(canvas, {
  onStateChange(state) {
    syncOverlayVisibility(state);
    if (state === 'paused') {
      sound.suspend();
    } else if (state === 'playing') {
      sound.resume();
    }
  },
  onPhaseChange() {
    syncPowerupUI();
  },
  onLivesChange(lives) {
    syncLivesUI(lives);
  },
  onScoreChange({ score, combo, bestScore }) {
    hudScore.textContent = String(score);
    if (combo >= 2) {
      hudCombo.textContent = `STREAK ×${combo}`;
      hudCombo.hidden = false;
    } else {
      hudCombo.hidden = true;
    }
    syncBestUI(bestScore);
    syncPowerupUI();
  },
  onDrop() {
    sound.playDrop();
  },
  onPlace(floor) {
    sound.playPlace(floor);
  },
  onPerfect(combo) {
    sound.playPerfect(combo);
  },
  onMiss() {
    sound.playMiss();
  },
  onEdgeTip() {
    sound.playEdgeTip();
  },
  onRevive() {
    sound.playRevive();
    syncLivesUI(3, true);
  },
  onWreckingSwing() {
    sound.playWreckingSwing();
  },
  onWreckingSmash() {
    sound.playWreckingSmash();
  },
  onNewBest() {
    sound.playNewBest();
  },
  onGameOver({ score, maxCombo, isNewBest }) {
    sound.playGameOver();
    runsSinceAd += 1;

    progress = {
      bestScore: Math.max(progress.bestScore, score),
      bestCombo: Math.max(progress.bestCombo, maxCombo),
      gamesPlayed: progress.gamesPlayed + 1,
    };

    syncBestUI(progress.bestScore);
    finalScore.textContent = String(score);
    finalBest.textContent = String(progress.bestScore);
    finalCombo.textContent = String(maxCombo);
    gameoverNewBest.hidden = !isNewBest;
    gameoverAdMsg.hidden = true;
    gameoverAdMsg.textContent = '';

    playablesSDK.sendScore(score);
    playablesSDK.saveProgress(progress);
  },
});

// Signal first frame as soon as the canvas paints.
game.renderNow();
playablesSDK.firstFrameReady();
game.startLoop();

function startNewRun() {
  sound.unlock();
  hudScore.textContent = '0';
  hudCombo.hidden = true;
  gameoverAdMsg.hidden = true;
  gameoverAdMsg.textContent = '';
  syncLivesUI(3);
  game.startNewGame();
}

function runLocalAdPreview(rewardId) {
  const durationMs = 3000;
  adRewardDesc.textContent =
    rewardId === REWARD_IDS.WRECKING_BALL
      ? 'Watch 3s preview to swing the Wrecking Ball and smash the top block.'
      : 'Watch 3s preview to revive with 3 fresh lives.';

  adProgressFill.style.width = '0%';
  adCountdown.textContent = 'Reward in 3s…';

  sound.suspend();
  screenTitle.hidden = true;
  screenPause.hidden = true;
  screenGameover.hidden = true;
  screenAdPreview.hidden = false;
  btnPause.hidden = true;
  btnWreckingBall.hidden = true;

  return new Promise((resolve) => {
    let settled = false;
    let raf = null;
    const startedAt = performance.now();

    const finish = (earned) => {
      if (settled) return;
      settled = true;
      if (raf !== null) {
        window.cancelAnimationFrame(raf);
      }
      btnAdSkip.removeEventListener('click', handleSkip);
      screenAdPreview.hidden = true;
      sound.resume();
      resolve(earned);
    };

    const handleSkip = () => {
      finish(false);
    };
    btnAdSkip.addEventListener('click', handleSkip);

    const step = (now) => {
      if (settled) return;
      const elapsed = now - startedAt;
      const pct = Math.min(1, elapsed / durationMs);
      const remaining = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));
      adProgressFill.style.width = `${(pct * 100).toFixed(1)}%`;
      adCountdown.textContent = remaining > 0 ? `Reward in ${remaining}s…` : 'Claiming reward…';

      if (elapsed >= durationMs) {
        finish(true);
        return;
      }
      raf = window.requestAnimationFrame(step);
    };

    raf = window.requestAnimationFrame(step);
  });
}

async function handleWreckingBallAd() {
  btnWreckingBall.blur();
  if (adInFlight || !game.canUseWreckingBall()) return;

  adInFlight = true;
  sound.unlock();
  const wasPlaying = game.state === 'playing';
  if (wasPlaying) {
    game.pause();
  }
  syncOverlayVisibility(game.state);

  try {
    const { earned } = await playablesSDK.requestRewardedAd(REWARD_IDS.WRECKING_BALL, {
      simulateLocal: runLocalAdPreview,
    });

    adInFlight = false;
    if (game.state === 'paused') {
      game.resume();
    } else {
      syncOverlayVisibility(game.state);
    }

    if (earned) {
      game.triggerWreckingBall();
    } else {
      showToast('Ad skipped or unavailable — no block removed.');
    }
  } catch {
    adInFlight = false;
    if (game.state === 'paused') {
      game.resume();
    } else {
      syncOverlayVisibility(game.state);
    }
    showToast('Ad unavailable right now.');
  }
}

async function handleReviveAd() {
  btnRevive.blur();
  if (adInFlight || game.state !== 'gameover') return;

  adInFlight = true;
  sound.unlock();
  btnRevive.disabled = true;
  btnPlayAgain.disabled = true;
  gameoverAdMsg.hidden = true;
  syncOverlayVisibility(game.state);

  try {
    const { earned } = await playablesSDK.requestRewardedAd(REWARD_IDS.REVIVE, {
      simulateLocal: runLocalAdPreview,
    });

    adInFlight = false;
    btnRevive.disabled = false;
    btnPlayAgain.disabled = false;

    if (earned) {
      game.revive();
    } else {
      syncOverlayVisibility(game.state);
      gameoverAdMsg.textContent = 'Ad skipped or unavailable — try again or start a new run.';
      gameoverAdMsg.hidden = false;
    }
  } catch {
    adInFlight = false;
    btnRevive.disabled = false;
    btnPlayAgain.disabled = false;
    syncOverlayVisibility(game.state);
    gameoverAdMsg.textContent = 'Ad unavailable right now — try again or Play Again.';
    gameoverAdMsg.hidden = false;
  }
}

async function handlePlayAgain() {
  if (startingRun || adInFlight) return;
  startingRun = true;
  btnPlayAgain.disabled = true;
  btnRevive.disabled = true;

  try {
    if (runsSinceAd >= 3) {
      runsSinceAd = 0;
      await playablesSDK.requestInterstitialAd();
    }
    startNewRun();
  } finally {
    btnPlayAgain.disabled = false;
    btnRevive.disabled = false;
    startingRun = false;
  }
}

// Button controls
btnPlay.addEventListener('click', () => {
  startNewRun();
});

btnRevive.addEventListener('click', () => {
  handleReviveAd();
});

btnPlayAgain.addEventListener('click', () => {
  handlePlayAgain();
});

btnResume.addEventListener('click', () => {
  sound.unlock();
  game.resume();
});

btnRestartPause.addEventListener('click', () => {
  startNewRun();
});

btnPause.addEventListener('click', () => {
  btnPause.blur();
  if (adInFlight) return;
  if (game.state === 'playing') {
    game.pause();
  } else if (game.state === 'paused') {
    sound.unlock();
    game.resume();
  }
});

btnMute.addEventListener('click', () => {
  btnMute.blur();
  sound.unlock();
  sound.toggleUserMute();
  syncMuteUI();
});

btnWreckingBall.addEventListener('click', () => {
  handleWreckingBallAd();
});

// Canvas tap / click to drop or start
canvas.addEventListener('pointerdown', (e) => {
  if (adInFlight) return;
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  sound.unlock();
  if (game.state === 'playing') {
    game.dropBlock();
  } else if (game.state === 'title') {
    startNewRun();
  }
});

// Keyboard support (never call preventDefault on Escape per YouTube Playables rules)
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;

  if (e.code === 'Escape') {
    if (adInFlight) return;
    if (game.state === 'playing') {
      game.pause();
    } else if (game.state === 'paused') {
      sound.unlock();
      game.resume();
    }
    return;
  }

  if (e.code === 'KeyM') {
    sound.unlock();
    sound.toggleUserMute();
    syncMuteUI();
    return;
  }

  if (adInFlight) return;

  if (e.code === 'KeyP') {
    if (game.state === 'playing') {
      game.pause();
    } else if (game.state === 'paused') {
      sound.unlock();
      game.resume();
    }
    return;
  }

  if (e.code === 'KeyW') {
    if (game.canUseWreckingBall()) {
      handleWreckingBallAd();
    }
    return;
  }

  if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowDown') {
    const activeEl = document.activeElement;
    const isButtonFocused = activeEl && activeEl.tagName === 'BUTTON';

    if (game.state === 'playing') {
      e.preventDefault();
      sound.unlock();
      game.dropBlock();
      return;
    }

    if ((e.code === 'Space' || e.code === 'Enter') && isButtonFocused) {
      return;
    }

    if (game.state === 'title') {
      e.preventDefault();
      startNewRun();
    } else if (game.state === 'gameover') {
      e.preventDefault();
      handlePlayAgain();
    }
  }
});

// Responsive resize observer
if (typeof ResizeObserver !== 'undefined') {
  const observer = new ResizeObserver(() => {
    game.resize();
  });
  observer.observe(stage);
} else {
  window.addEventListener('resize', () => game.resize());
}

// SDK system events & initial cloud save load
sound.setPlatformEnabled(playablesSDK.isAudioEnabled());
syncMuteUI();
syncLivesUI(3);
syncOverlayVisibility(game.state);

playablesSDK.onAudioEnabledChange((enabled) => {
  sound.setPlatformEnabled(enabled);
  syncMuteUI();
});

playablesSDK.onPause(() => {
  if (game.state === 'playing') {
    game.pause();
  } else {
    sound.suspend();
  }
});

playablesSDK.onResume(() => {
  sound.resume();
});

(async () => {
  progress = await playablesSDK.loadProgress();
  game.setBestScore(progress.bestScore);
  syncBestUI(progress.bestScore);
  playablesSDK.gameReady();
})();
