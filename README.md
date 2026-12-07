# My Kitchen

My Kitchen is Kaelen’s personal cookbook app. It is a vanilla PWA with the home-screen name **Kitchen**.

This repo is public. It is **not published** to GitHub Pages yet. Do not enable Pages or deploy until Kaelen explicitly says to push it live.

## Status

Phase 3 adds the Grocery builder. Pick recipes from the Library or recipe detail, then copy a combined shopping list grouped by department. Recipe selections, serving counts, and already-have marks are saved on this device. The searchable Library, recipe detail, serving scaler, cook mode, and offline access after the first load are available. Add is a placeholder for a later phase. The Library uses the sanitized catalog in `data/recipes.json`. The interface uses herb and citrus glass with layered lemon and sage light and a reduced-transparency mode.

## Local use

Node.js 22 or newer:

```sh
npm test
npm run dev
```

Open <http://127.0.0.1:4173/my-kitchen/>.

To rebuild the catalog from a local snapshot (Forge/Codex only, after Maria's Page is copied to the box):

```sh
KITCHEN_SNAPSHOT=/workspace/my-kitchen-notes/page-source.txt npm run sync
```

`npm run sync` writes `data/recipes.json` and fails if blocked private patterns appear. The raw snapshot stays on the box and is not part of this repo.

## Skills

The skills in `.agents/skills` and `.cursor/skills` are copies from [mattpocock/skills](https://github.com/mattpocock/skills) (commit `bbadaa631c37af594e5a05c9cefacd9956136b18`) under the MIT License. Copyright (c) 2026 Matt Pocock. See `.agents/skills/THIRD_PARTY_NOTICES.md`.
