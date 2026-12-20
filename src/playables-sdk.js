const STORAGE_KEY = 'skyline_stack_save_v1';
const LOAD_TIMEOUT_MS = 2000;

export const REWARD_IDS = {
  REVIVE: 'revive-extra-lives',
  WRECKING_BALL: 'wrecking-ball-undo',
};

let firstFrameSent = false;
let gameReadySent = false;

function getSDK() {
  return typeof window !== 'undefined' && window.ytgame ? window.ytgame : null;
}

function defaultProgress() {
  return { bestScore: 0, bestCombo: 0, gamesPlayed: 0 };
}

function normalizeProgress(raw) {
  if (!raw || typeof raw !== 'object') {
    return defaultProgress();
  }
  return {
    bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    bestCombo: Math.max(0, Math.floor(Number(raw.bestCombo) || 0)),
    gamesPlayed: Math.max(0, Math.floor(Number(raw.gamesPlayed) || 0)),
  };
}

function readLocalProgress() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    return normalizeProgress(JSON.parse(raw));
  } catch {
    return defaultProgress();
  }
}

function writeLocalProgress(progress) {
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage errors inside restricted iframes.
  }
}

function withTimeout(promise, ms) {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);

    Promise.resolve(promise)
      .then((value) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(value);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

export const playablesSDK = {
  isInPlayablesEnv() {
    return Boolean(getSDK()?.IN_PLAYABLES_ENV);
  },

  firstFrameReady() {
    if (firstFrameSent) return;
    firstFrameSent = true;
    try {
      getSDK()?.game?.firstFrameReady?.();
    } catch {
      // Safe no-op outside YouTube Playables.
    }
  },

  gameReady() {
    if (gameReadySent) return;
    gameReadySent = true;
    try {
      getSDK()?.game?.gameReady?.();
    } catch {
      // Safe no-op outside YouTube Playables.
    }
  },

  isAudioEnabled() {
    try {
      const sdk = getSDK();
      if (sdk?.IN_PLAYABLES_ENV && sdk?.system?.isAudioEnabled) {
        return Boolean(sdk.system.isAudioEnabled());
      }
    } catch {
      // Fallback to enabled locally.
    }
    return true;
  },

  onAudioEnabledChange(callback) {
    if (typeof callback !== 'function') return () => {};
    try {
      const sdk = getSDK();
      if (!sdk?.IN_PLAYABLES_ENV) return () => {};
      const unsubscribe = sdk?.system?.onAudioEnabledChange?.((enabled) => {
        callback(Boolean(enabled));
      });
      if (typeof unsubscribe === 'function') {
        return unsubscribe;
      }
    } catch {
      // Ignore if unavailable.
    }
    return () => {};
  },

  onPause(callback) {
    if (typeof callback !== 'function') return () => {};
    const sdk = getSDK();
    let unsubSdk = null;
    try {
      unsubSdk = sdk?.system?.onPause?.(callback);
    } catch {
      unsubSdk = null;
    }

    // Inside YouTube Playables, rely exclusively on ytgame.system.onPause (no Page Visibility API).
    if (sdk?.IN_PLAYABLES_ENV) {
      return () => {
        if (typeof unsubSdk === 'function') {
          unsubSdk();
        }
      };
    }

    const handleVisibility = () => {
      if (document.hidden) {
        callback();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (typeof unsubSdk === 'function') {
        unsubSdk();
      }
    };
  },

  onResume(callback) {
    if (typeof callback !== 'function') return () => {};
    const sdk = getSDK();
    let unsubSdk = null;
    try {
      unsubSdk = sdk?.system?.onResume?.(callback);
    } catch {
      unsubSdk = null;
    }

    // Inside YouTube Playables, rely exclusively on ytgame.system.onResume (no Page Visibility API).
    if (sdk?.IN_PLAYABLES_ENV) {
      return () => {
        if (typeof unsubSdk === 'function') {
          unsubSdk();
        }
      };
    }

    const handleVisibility = () => {
      if (!document.hidden) {
        callback();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (typeof unsubSdk === 'function') {
        unsubSdk();
      }
    };
  },

  sendScore(value) {
    const score = Math.max(0, Math.floor(Number(value) || 0));
    try {
      getSDK()?.engagement?.sendScore?.({ value: score });
    } catch {
      // Safe no-op outside YouTube Playables.
    }
  },

  async loadProgress() {
    const sdk = getSDK();
    if (sdk?.IN_PLAYABLES_ENV) {
      if (!sdk?.game?.loadData) {
        return defaultProgress();
      }
      const cloudRaw = await withTimeout(sdk.game.loadData(), LOAD_TIMEOUT_MS);
      if (!cloudRaw || typeof cloudRaw !== 'string') {
        return defaultProgress();
      }
      try {
        return normalizeProgress(JSON.parse(cloudRaw));
      } catch {
        return defaultProgress();
      }
    }

    return readLocalProgress();
  },

  async saveProgress(state) {
    const normalized = normalizeProgress(state);
    const sdk = getSDK();
    if (sdk?.IN_PLAYABLES_ENV) {
      if (!sdk?.game?.saveData) return;
      try {
        await withTimeout(sdk.game.saveData(JSON.stringify(normalized)), LOAD_TIMEOUT_MS);
      } catch {
        // Safe no-op if cloud save fails.
      }
      return;
    }

    writeLocalProgress(normalized);
  },

  async requestInterstitialAd() {
    const sdk = getSDK();
    if (!sdk?.IN_PLAYABLES_ENV || !sdk?.ads?.requestInterstitialAd) {
      return;
    }

    try {
      await sdk.ads.requestInterstitialAd();
    } catch {
      // Never block gameplay if ad fails or is unavailable.
    }
  },

  async requestRewardedAd(rewardId, { simulateLocal } = {}) {
    const sdk = getSDK();
    if (sdk?.IN_PLAYABLES_ENV) {
      if (!sdk?.ads?.requestRewardedAd) {
        return {
          earned: false,
          simulated: false,
          unavailable: true,
        };
      }
      try {
        const result = await sdk.ads.requestRewardedAd(String(rewardId));
        return {
          earned: result !== false,
          simulated: false,
        };
      } catch {
        return {
          earned: false,
          simulated: false,
          unavailable: true,
        };
      }
    }

    if (typeof simulateLocal === 'function') {
      const earned = Boolean(await simulateLocal(rewardId));
      return {
        earned,
        simulated: true,
      };
    }

    return {
      earned: false,
      simulated: true,
    };
  },
};
