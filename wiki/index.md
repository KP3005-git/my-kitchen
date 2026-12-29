# My Kitchen wiki — index

Persistent project context for My Kitchen, maintained by agents under the rules in [AGENTS.md](../AGENTS.md). Start here, then open the topic page you need.

## Overview

- Kaelen's personal cookbook app: a vanilla PWA with the home-screen name Kitchen.
- The Library screen searches and filters Maria's catalog and recipes added on the device. Recipe detail has a serving scaler and step-by-step cook mode. Grocery combines ingredients from selected recipes into a list grouped by department. Works offline after the first successful load.
- Public repo, not published to GitHub Pages yet. Do not enable Pages or deploy until Kaelen explicitly says to push it live.
- Local checks: npm test, npm run dev (Node.js 22 or newer).

## Wiki pages

- [Kitchen theme](theme.md) — butcher-block background, frosted recipe cards, course icons and reduced transparency.
- [Recipe browsing](recipe-browsing.md) — course tiles, grouped overnight oats, favorites, and recent recipes.
- [Cookbook sources](cookbook-sources.md) — Maria’s live sheet, device cache, bundled fallback, and recipe validation.
- [log.md](log.md) — append-only chronological log of wiki changes.


## Key repo docs

- [README.md](../README.md) — project overview and setup
- [docs/SYNC.md](../docs/SYNC.md) — sync notes
- [docs/screenshots/](../docs/screenshots/) — PR screenshots
- [AGENTS.md](../AGENTS.md) — agent rules and wiki schema.
