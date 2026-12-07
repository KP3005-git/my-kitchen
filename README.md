# My Kitchen

My Kitchen is Kaelen's personal cookbook app. It will be a vanilla PWA, like [Habit Tracker](https://github.com/KP3005-git/habit-tracker) and [The Library](https://github.com/KP3005-git/the-library), once the later phases land. The home-screen short name will be **Kitchen**.

This repo is public. It is **not published** to GitHub Pages yet. Do not enable Pages or deploy until Kaelen explicitly says to push it live.

## Status

Phase 1 is the data sync. There is no UI yet. A sanitized `data/recipes.json` is built from a snapshot of Maria's cookbook Page (never from her live store, and never committed as raw Page source).

## Local use

Node.js 22 or newer:

```sh
npm test
npm run build
```

To rebuild the catalog from a local snapshot (Forge/Codex only, after Maria's Page is copied to the box):

```sh
KITCHEN_SNAPSHOT=/workspace/my-kitchen-notes/page-source.txt npm run sync
```

`npm run sync` writes `data/recipes.json` and fails if blocked private patterns appear. The raw snapshot stays on the box and is not part of this repo.

## Skills

The skills in `.agents/skills` and `.cursor/skills` are copies from [mattpocock/skills](https://github.com/mattpocock/skills) (commit `bbadaa631c37af594e5a05c9cefacd9956136b18`) under the MIT License. Copyright (c) 2026 Matt Pocock. See `.agents/skills/THIRD_PARTY_NOTICES.md`.
