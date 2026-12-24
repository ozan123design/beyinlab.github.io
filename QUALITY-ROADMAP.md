# PlayTroop Quality-First Upgrade Plan

## Non-negotiable release gates
- A game is not published because it increases the game count. It must pass desktop and touch-device play tests.
- Prefer original, licensed art packs (CC0 or explicit commercial-use permission) over CSS/SVG placeholder illustrations.
- Keep each game's art style coherent: one character set, environment set, UI set, and audio set per game.
- No broken asset URLs, missing textures, console errors, unresponsive touch controls, or stuck pause/restart states.
- Preserve the current site and existing games while changes are developed on a separate branch.

## Current repository baseline (2026-12-24)
- Existing site is a static GitHub Pages project with multiple independent game pages.
- Current games include Jungle Marble (canvas), Tampon Arenası (canvas with car SVGs), Jungle Quest 3D (Three.js), Neon Tetris, Brick Breaker, Sudoku, Okey, Pişti, memory, word and board/puzzle games.
- Several game-card illustrations are hand-authored SVG/emoji/CSS placeholders; these are not the desired final art quality.
- Jungle Quest 3D builds most of its scene from primitive Three.js meshes and generated textures. It is a candidate for an art-led rebuild using real licensed models and textures.
- Main branch remains untouched. Work is isolated on `playtroop-quality-lab`.

## Asset policy and initial library
- Kenney Platformer Kit: CC0 1.0, 140+ 3D platformer models; commercial use permitted, attribution optional. Official pack: https://kenney-assets.itch.io/platformer-kit
- Kenney official asset library: https://kenney.nl/assets
- Every imported pack must have its original license/credits file retained under `assets/licenses/`.
- Do not assume a pack is CC0 just because it is free. Check the individual creator's license before shipping.

## Work order
1. Inventory every game, its controls, assets, load behavior, and mobile layout.
2. Fix broken links, input bugs, pause/restart issues, scaling, and performance before adding more games.
3. Replace placeholder game-card art with consistent, real artwork.
4. Rebuild the strongest flagship game first using real licensed models, textures, animation, particles, and sound.
5. Add further games only when they meet the same art and reliability bar.
6. Add analytics only with privacy-respecting consent and a clear privacy notice; add ads only after gameplay and policy compliance are stable.

## Current first rebuild candidate
Jungle Quest 3D: Three.js is already present, but its character/environment are mostly primitive meshes and procedural textures. The visual upgrade should use a coherent licensed 3D character/environment pack rather than adding more primitives.


## Work completed on the quality branch (2026-12-24)
- Corrected runner collision checks to use the runner's interpolated world position rather than the destination lane. This prevents false hits and missed pickups during lane transitions.
- Reduced the renderer pixel-ratio cap on narrow/mobile screens and re-applies it after resize.
- Added a persistent best-distance record to Jungle Quest.
- Added keyboard Escape pause/resume behavior and automatic pause when the page is backgrounded.
- Added `assets/README.md` documenting the verified CC0 asset source and the rule that asset packs are building blocks, not ready-made games.

## Current limitations (do not claim otherwise)
- The Kenney Platformer Kit archive has not yet been imported. Its official page and CC0 license are verified, but the binary archive is not present in the repository.
- The branch has not been browser-tested on physical Android/iOS devices.
- None of these branch changes have been published to the live/default branch.
