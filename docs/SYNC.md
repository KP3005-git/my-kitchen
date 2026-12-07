# Sync

Maria's cookbook Page is the source of truth. It lives in her store and must not be committed here. Forge/Codex sync a snapshot into the public catalog.

Page: [Kaelen's Cookbook](https://cursor.com/canvas/store-034aae02-b207-48f2-ade5-31c86b612f3a/6ae076a1-6301-4b9d-a785-2c67eb58ff94)

## Flow

1. Maria updates the Page when recipes, likes and dislikes, or grocery notes change.
2. When those change, a snapshot of the Page source is copied to `/workspace/my-kitchen-notes/` and Forge is pinged.
3. Forge/Codex runs `KITCHEN_SNAPSHOT=/workspace/my-kitchen-notes/page-source.txt npm run sync`.
4. The script writes `data/recipes.json`, prints counts, and fails if blocked patterns appear or the recipe counts do not match the expected totals.
5. The catalog update goes up as a PR. 390px screenshots are required once there is a UI; data-only Phase 1 PRs say so.

Never parse the live store straight into a commit. The snapshot is the input. The raw snapshot stays on the box.

## Included in the public catalog

- Recipe id, name, status, course, time, servings, cost, ingredients, steps, substitutions, storage, why, and source text
- Source links (`href` and `hrefLabel`) when Maria provided them
- A `protein` field only if it appears as its own field on the Page (mentions inside other fields are left in place)
- Likes and dislikes
- Kitchen notes (shop, food budget, equipment, meal-prep rhythm)
- Grocery staples grouped by department, plus week-level grocery estimates

`UNKNOWN` and the string "Not yet known" are stored as `null`. Empty ingredient and step lists stay empty; they are not invented.

## Excluded

- The raw snapshot and store files
- Internal store paths (`/cursor/stores/`, `/home/box/`, `/agent-data/`)
- Staff or agent process notes (agent ids, SendToAgent, question cards, staff reports, usage-pool notes)

Kaelen and Maria confirmed the recipes, likes and dislikes, and grocery notes on the Page may be public.
