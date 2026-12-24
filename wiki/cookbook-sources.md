# Cookbook sources

Maria edits the My Kitchen Cookbook Google Sheet. The app prefers the live Recipes, Ingredients, and Steps CSV exports, then the last validated sheet copy on the device, then the bundled catalog. The Library opens immediately with the cache or bundle while the sheet refreshes.

The sheet needs **Anyone with the link, Viewer** sharing for the public app and is still private. The bundled catalog supplies likes, dislikes, kitchen notes, and grocery data. Recipes created through Add are stored on the device and merged after the catalog recipes.

- [Sync and sharing](../docs/SYNC.md)
- [Sheet loading and cache](../src/cookbook-sheet.js)
- [Bundled catalog](../data/recipes.json)
- [Issue #11](https://github.com/KP3005-git/my-kitchen/issues/11)
