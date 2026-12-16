# Skyline Stack

A lightweight, zero-dependency HTML5 Canvas arcade crane tower-building game built for **YouTube Playables**.

## Features
- **Swinging Crane Physics:** An overhead crane swings each floor on a pendulum cable—tap, click, or press `Space` / `Enter` / `ArrowDown` to release and drop it onto your tower.
- **Logarithmic Speed Ramp:** Starts gentle and approachable through floor 10, then climbs smoothly into a brisk challenge toward floor 20+.
- **3 Lives & Revive Ad:** Misses cost 1 life (3 hearts total). On Game Over, players can **Watch Ad to Revive** (`revive-extra-lives`) for 3 fresh lives.
- **Wrecking Ball Ad Power-Up:** Press `W` or tap **Wrecking Ball** (`wrecking-ball-undo`) to watch a rewarded ad and swing a wrecking ball in to smash off the previous top floor.
- **YouTube Playables Monetization & SDK Ready:** Integrates `https://www.youtube.com/game_api/v1` (`firstFrameReady`, `gameReady`, `isAudioEnabled`, `onAudioEnabledChange`, `onPause`, `onResume`, `sendScore`, `loadData`, `saveData`, `requestInterstitialAd`, and `requestRewardedAd`), with a 3-second local Dev Preview modal outside YouTube.
- **Responsive & Accessible:** Adapts cleanly across `9:16`, `1:1`, `4:3`, and `16:9` containers, respects `prefers-reduced-motion`, and never blocks `Escape`.

## Play Locally
Start the zero-dependency dev server:

```sh
node scripts/dev-server.mjs
```

Then open `http://127.0.0.1:8080`.

### Test with YouTube Playables CSP Headers
Run the dev server with `--csp` to attach YouTube Playables' production `Content-Security-Policy` header:

```sh
node scripts/dev-server.mjs --csp
```

## Package for YouTube Playables
Create the submission-ready `.zip` bundle (`index.html` at the archive root with POSIX `/` paths):

```sh
node scripts/package-playable.mjs
```

Output: `dist/skyline-stack-playable.zip`

## Monetization Notes for YouTube Playables
- **Pre-roll Ads:** Handled automatically by YouTube while the game loads.
- **Rewarded Ads (`requestRewardedAd`):** Wired for **Revive (`revive-extra-lives`)** and **Wrecking Ball (`wrecking-ball-undo`)**. When testing locally outside YouTube, a 3-second Dev Preview modal simulates completion or skipping.
- **Interstitial Ads (`requestInterstitialAd`):** Triggered every 3rd **Play Again** inside YouTube Playables.
- **Important:** Real ad revenue only pays out once your game is approved in the **YouTube Playables** program (or distributed via an approved HTML5 Playables partner) and monetization is enabled in the Playables Developer Portal.
