import { findBlocked, sanitizeText } from '../scripts/privacy.mjs';
import { courses, localStatus } from './library.js';

export const localKey = 'my-kitchen:local-recipes';

const optionalText = ['time', 'servings', 'substitutions', 'storage', 'why', 'source', 'hrefLabel'];

function clean(value) {
  if (typeof value !== 'string') return null;
  const text = sanitizeText(value);
  return text && !findBlocked(text).length ? text : null;
}

function safeLink(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    const decoded = decodeURIComponent(url.href);
    if (['http:', 'https:'].includes(url.protocol) &&
        !findBlocked(decoded).length && !findBlocked(url.href).length) return url.href;
  } catch {
    // Missing and invalid links are represented as unknown.
  }
  return null;
}

function lines(value) {
  return typeof value === 'string' ? value.split(/\r?\n/) : Array.isArray(value) ? value : [];
}

function normalize(input) {
  const ingredients = lines(input.ingredients).map(clean).filter(Boolean);
  const steps = lines(input.steps).flatMap((step) => {
    const title = clean(typeof step === 'string' ? step : step?.title);
    const detail = clean(step?.detail);
    return title ? [{ title, detail }] : [];
  });
  return {
    name: clean(input.name),
    course: courses.slice(1).includes(input.course) ? input.course : null,
    status: localStatus,
    ...Object.fromEntries(optionalText.map((key) => [key, clean(input[key])])),
    ingredients: ingredients.length ? ingredients : null,
    steps: steps.length ? steps : null,
    href: safeLink(input.href),
  };
}

export function validateLocalRecipe(input) {
  const recipe = normalize(input);
  const errors = {};
  if (!recipe.name) errors.name = 'Enter a recipe name.';
  if (!recipe.course) errors.course = 'Choose a course.';
  if (!recipe.ingredients && !recipe.steps) {
    const message = 'Enter at least one ingredient or step.';
    errors.ingredients = message;
    errors.steps = message;
  }
  if (typeof input.href === 'string' && input.href.trim() && !recipe.href) {
    errors.href = 'Enter a valid public link starting with http:// or https://.';
  }
  return { recipe, errors };
}

function isLocalId(id) {
  return typeof id === 'string' && /^local-[a-z0-9]+$/.test(id) && !findBlocked(id).length;
}

export function loadLocalRecipes(store) {
  const stored = JSON.parse(store.getItem(localKey) ?? '[]');
  if (!Array.isArray(stored)) throw new Error('Invalid recipe storage');
  return stored.flatMap((entry) => entry && isLocalId(entry.id)
    ? [{ id: entry.id, ...normalize(entry) }].filter((recipe) =>
      recipe.name && recipe.course && (recipe.ingredients || recipe.steps))
    : []);
}

export function saveLocalRecipe(store, input, id) {
  const { recipe, errors } = validateLocalRecipe(input);
  if (Object.keys(errors).length) return { errors };
  const recipes = loadLocalRecipes(store);
  const index = id === undefined ? -1 : recipes.findIndex((entry) => entry.id === id);
  if (id !== undefined && index === -1) throw new Error('Recipe no longer exists');
  const saved = { id: id ?? 'local-' + crypto.randomUUID().replaceAll('-', ''), ...recipe };
  if (index === -1) recipes.unshift(saved);
  else recipes[index] = saved;
  store.setItem(localKey, JSON.stringify(recipes));
  return { recipe: saved };
}

export function deleteLocalRecipe(store, id) {
  const recipes = loadLocalRecipes(store);
  store.setItem(localKey, JSON.stringify(recipes.filter((recipe) => recipe.id !== id)));
}

export function exportLocalRecipe(input, format) {
  const recipe = { id: isLocalId(input.id) ? input.id : null, ...normalize(input) };
  if (format === 'json') return JSON.stringify(recipe, null, 2);
  const fields = [
    ['Course', recipe.course], ['Status', recipe.status], ['Time', recipe.time], ['Servings', recipe.servings],
    ['Ingredients', recipe.ingredients?.map((item) => '- ' + item).join('\n')],
    ['Steps', recipe.steps?.map(({ title, detail }, index) =>
      (index + 1) + '. ' + title + (detail ? '\n   ' + detail : '')).join('\n')],
    ['Substitutions', recipe.substitutions], ['Storage', recipe.storage], ['Why', recipe.why],
    ['Source', recipe.source], ['Source link', recipe.href && [recipe.hrefLabel, recipe.href].filter(Boolean).join(' — ')],
  ];
  return [recipe.name, ...fields.flatMap(([label, value]) => value ? [label + '\n' + value] : [])].filter(Boolean).join('\n\n');
}
