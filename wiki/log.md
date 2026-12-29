# My Kitchen wiki — log

Append-only. Newest entries go at the bottom. Format: `## [YYYY-MM-DD] <operation> | <title>`.

## [2026-12-17] ingest | Wiki created

- Created `wiki/index.md` and `wiki/log.md`, and added the wiki schema to `AGENTS.md`, following Karpathy's LLM Wiki pattern.
- Installed all 27 stable Matt Pocock skills (engineering and productivity) in `.agents/skills/` and `.cursor/skills/`, keeping the repo's `pr` rule (phone-width screenshots, agents never merge).

## [2026-12-23] ingest | Live cookbook sheet

- Documented Maria's [live sheet and the recipe fallback order](cookbook-sources.md) for issue #11. The sheet is still private, so the app uses the device cache or bundled catalog when the export is unavailable.

## [2026-12-29] ingest | Recipe browsing reorganization

- Documented [recipe browsing](recipe-browsing.md) for issue #13, including Drinks, category totals, the Overnight Oats group, and device favorites and recents.

## [2026-12-29] ingest | Library navigation from Favorites

- Fixed issue #13’s Favorites navigation. Tapping the active Library tab returns to the tiles. Grocery and Add clear Favorites while preserving ordinary course filters. The recipe detail’s ← Library link returns to the originating list.

## [2026-12-29] ingest | Kitchen theme

- Documented the [kitchen theme](theme.md), including offline wood grain, frosted cream surfaces, decorative course icons and the reduced-transparency fallback.

## [2026-12-29] ingest | Crossed silver utensils

- Replaced the green pot in the header and app icons with a silver fork and knife on terracotta for #13. Documented the [SVG and rendering workflow](theme.md) and saved the [original icon](../docs/screenshots/before-icon.png) and [390px home view](../docs/screenshots/before-icon-390.png).
