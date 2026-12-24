import { assertPublicSafe } from '../scripts/privacy.mjs';
import { courses, statuses } from './library.js';
import { safeLink } from './recipe-text.js';

export const catalogCourses = courses.slice(1);
export const catalogStatuses = statuses.slice(1, -1);
export const optionalRecipeText = ['time', 'servings', 'cost', 'substitutions', 'storage', 'why', 'source', 'hrefLabel'];

const nonempty = (value) => typeof value === 'string' && Boolean(value.trim());
const nullableText = (value) => value === null || typeof value === 'string';

export function assertCatalogRecipes(recipes) {
  if (!Array.isArray(recipes) || !recipes.length) throw new Error('Catalog has no recipes');
  const ids = new Set();
  for (const recipe of recipes) {
    if (!recipe || !nonempty(recipe.id) || !nonempty(recipe.name) ||
        !catalogStatuses.includes(recipe.status) || !catalogCourses.includes(recipe.course) ||
        !optionalRecipeText.every((field) => nullableText(recipe[field])) ||
        (recipe.href !== null && !safeLink(recipe.href)) ||
        !Array.isArray(recipe.ingredients) || !recipe.ingredients.every(nonempty) ||
        !Array.isArray(recipe.steps) || !recipe.steps.every((step) =>
          step && nonempty(step.title) && nullableText(step.detail))) {
      throw new Error('Catalog has an invalid recipe structure');
    }
    if (ids.has(recipe.id)) throw new Error('Catalog has duplicate recipe ids');
    ids.add(recipe.id);
  }
  assertPublicSafe(recipes);
}
