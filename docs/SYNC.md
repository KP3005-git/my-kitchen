# Cookbook sync

Maria edits [My Kitchen Cookbook](https://docs.google.com/spreadsheets/d/18_kyko2rNOU5N5NB3B_6evgeubu5sYWvdAzIuPYk4vo/edit), the live source for the Library's cookbook recipes.

## Live recipe loading

1. The app opens with the last validated sheet copy on the device, or the bundled `data/recipes.json` if there is no usable cached copy.
2. In the background, it requests CSV exports for Recipes, Ingredients, and Steps. The Recipes tab sets the library order. The other tabs join on `recipe_id` and sort by numeric `order`.
3. A usable refresh replaces the catalog recipes and is saved on the device. The app retains its fallback if the export fails or cannot be used. The service worker keeps the bundled app and catalog available offline after an initial load.

The public app needs the sheet shared as **Anyone with the link, Viewer**. The sheet is still private and its CSV export returns HTTP 401. The [phone screenshots](screenshots/) use the exported [CSV fixtures](../test/fixtures/) to exercise the live path and a mocked 401 to show the bundled fallback.

The bundled catalog supplies likes, dislikes, kitchen notes, and grocery data in every case. Recipes saved through Add are merged after the catalog with the existing ID and name matching behavior.

## Validation and privacy

Blank optional recipe fields and step details become `null`. Missing ingredient or step lists stay empty. Recipe rows need an ID, name, supported course, and supported status. The first valid row for each ID wins. The app uses the [shared privacy sanitizer](../scripts/privacy.mjs) before rendering or storing sheet recipes. Source links must be public HTTP(S) URLs that pass the blocked-pattern checks.

Keep private content out of the shareable sheet. The sanitizer governs what the app displays and caches. Link sharing exposes the sheet itself.

The build requires a nonempty recipe catalog with valid structure and unique IDs. It checks the entire bundled catalog for blocked content and accepts any recipe count that meets those requirements.

## Bundled snapshot

The existing [cookbook Page](https://cursor.com/canvas/store-034aae02-b207-48f2-ade5-31c86b612f3a/6ae076a1-6301-4b9d-a785-2c67eb58ff94) snapshot process produces the bundled catalog and its non-recipe data.

1. Copy a private Page snapshot to `/workspace/my-kitchen-notes/`.
2. Run `KITCHEN_SNAPSHOT=/workspace/my-kitchen-notes/page-source.txt npm run sync`. The legacy sync command reports differences from the Dec 6 snapshot counts and exits nonzero when they differ.
3. Review the generated catalog diff, run the tests and build, and include the repo's required evidence in the catalog update PR.

Keep raw snapshots and store files outside the repo. The public catalog excludes internal store paths and staff or agent process notes. Kaelen and Maria confirmed that cookbook recipes, likes and dislikes, and grocery notes may be public.
