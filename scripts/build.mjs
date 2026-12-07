import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertPublicSafe } from './privacy.mjs';
import { compareCounts, countRecipes } from './parse.mjs';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const recipesPath = join(root, 'data/recipes.json');

const raw = await readFile(recipesPath, 'utf8');
const catalog = JSON.parse(raw);
if (!Array.isArray(catalog.recipes) || catalog.recipes.length === 0) {
  throw new Error('data/recipes.json has no recipes');
}
assertPublicSafe(catalog);
const counts = countRecipes(catalog.recipes);
const mismatches = compareCounts(counts);
if (mismatches.length) {
  throw new Error(`Recipe counts do not match expected:\n  ${mismatches.join('\n  ')}`);
}
console.log(`Recipes OK: ${catalog.recipes.length} recipes, public-safe, counts match.`);
