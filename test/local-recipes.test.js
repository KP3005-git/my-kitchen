import assert from 'node:assert/strict';
import test from 'node:test';
import { filterRecipes, localStatus, mergeRecipes } from '../src/library.js';
import {
  deleteLocalRecipe, exportLocalRecipe, loadLocalRecipes, localKey,
  saveLocalRecipe, validateLocalRecipe,
} from '../src/local-recipes.js';
import { shouldShowInstallHint } from '../src/pwa.js';

const breakfast = {
  name: 'Lemon oats', course: 'Breakfast', ingredients: '1 cup oats\n1 tsp lemon zest',
  steps: 'Simmer the oats.\nStir in lemon zest.',
};

function fakeStore() {
  const values = new Map();
  return { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
}

test('requires a name, a course, and either an ingredient or a step', () => {
  const { errors } = validateLocalRecipe({ name: '  ', course: 'All', ingredients: '\n' });
  assert.deepEqual(Object.keys(errors), ['name', 'course', 'ingredients', 'steps']);
  const store = fakeStore();
  assert.deepEqual(saveLocalRecipe(store, {}).errors, errors);
  assert.equal(store.getItem(localKey), undefined);
  assert.deepEqual(validateLocalRecipe({ ...breakfast, steps: '' }).errors, {});
  assert.deepEqual(validateLocalRecipe({ ...breakfast, ingredients: '' }).errors, {});
  assert.ok(validateLocalRecipe({ ...breakfast, href: 'javascript:alert(1)' }).errors.href);
});

test('saves, reloads, edits, and deletes with a stable local ID', () => {
  const store = fakeStore();
  const { recipe } = saveLocalRecipe(store, breakfast);
  assert.match(recipe.id, /^local-/);
  assert.equal(recipe.status, localStatus);
  assert.deepEqual(loadLocalRecipes(store), [recipe]);
  const edit = saveLocalRecipe(store, { ...recipe, time: '12 minutes' }, recipe.id).recipe;
  assert.equal(edit.id, recipe.id);
  assert.deepEqual(loadLocalRecipes(store), [edit]);
  deleteLocalRecipe(store, recipe.id);
  assert.deepEqual(loadLocalRecipes(store), []);
  assert.throws(() => saveLocalRecipe(store, breakfast, recipe.id), /no longer exists/);
});

test('propagates disabled storage and quota failures', () => {
  const store = fakeStore();
  const { recipe } = saveLocalRecipe(store, breakfast);
  store.setItem = () => { throw new Error('quota'); };
  assert.throws(() => saveLocalRecipe(store, breakfast), /quota/);
  assert.throws(() => deleteLocalRecipe(store, recipe.id), /quota/);
  assert.deepEqual(loadLocalRecipes(store), [recipe]);
  store.getItem = () => { throw new Error('disabled'); };
  assert.throws(() => loadLocalRecipes(store), /disabled/);
});

test('exports readable text and catalog JSON with all filled fields', () => {
  const { recipe } = saveLocalRecipe(fakeStore(), {
    ...breakfast, time: '12 minutes', servings: '2', substitutions: 'Use lime', storage: 'Chill',
    why: 'Quick breakfast', href: 'https://example.com/oats', hrefLabel: 'Oat recipe',
  });
  const json = JSON.parse(exportLocalRecipe(recipe, 'json'));
  const text = exportLocalRecipe(recipe, 'text');
  assert.deepEqual(json, recipe);
  assert.equal(json.source, null);
  for (const value of [recipe.name, recipe.course, recipe.status, recipe.time, recipe.servings,
    ...recipe.ingredients, ...recipe.steps.map(({ title }) => title),
    recipe.substitutions, recipe.storage, recipe.why, recipe.href, recipe.hrefLabel]) {
    assert.ok(text.includes(value), value);
  }
  assert.doesNotMatch(text, /\bnull\b|\bundefined\b|\nSource\n/);
});

test('sanitizes recipe text before storage and again before export', () => {
  const store = fakeStore();
  const { recipe } = saveLocalRecipe(store, {
    ...breakfast, why: 'Easy /CURSOR/STORES/private/path', storage: 'Staff report about oats',
  });
  assert.equal(recipe.why, 'Easy');
  assert.equal(recipe.storage, null);
  assert.doesNotMatch(store.getItem(localKey), /private|staff report/i);
  const unsanitized = { ...recipe, source: 'Maria /cursor/stores/private/path',
    href: 'https://example.com/%63ursor/stores/private/path' };
  assert.equal(JSON.parse(exportLocalRecipe(unsanitized, 'json')).source, 'Maria');
  for (const format of ['text', 'json']) {
    assert.doesNotMatch(exportLocalRecipe(unsanitized, format), /private|cursor\/stores/i);
  }
});

test('Library searches and filters device recipes and prefers catalog IDs and names', () => {
  const { recipe } = saveLocalRecipe(fakeStore(), breakfast);
  const catalog = [{ id: 'page-oats', name: 'Apple oats', course: 'Breakfast', status: 'Suggested' }];
  const merged = mergeRecipes(catalog, [recipe]);
  assert.deepEqual(filterRecipes(merged, { query: 'zest', course: 'Breakfast', status: localStatus }), [recipe]);
  assert.deepEqual(mergeRecipes(catalog, [{ ...recipe, id: catalog[0].id }]), catalog);
  assert.deepEqual(mergeRecipes(catalog, [{ ...recipe, name: ' apple  OATS ' }]), catalog);
});

test('install hint respects standalone, dismissal, iOS and Android availability', () => {
  assert.equal(shouldShowInstallHint({ standalone: true, isiOS: true, canInstall: true }), false);
  assert.equal(shouldShowInstallHint({ dismissed: true, isiOS: true, canInstall: true }), false);
  assert.equal(shouldShowInstallHint({ isiOS: true }), true);
  assert.equal(shouldShowInstallHint({ canInstall: true }), true);
  assert.equal(shouldShowInstallHint({ isiOS: false, canInstall: false }), false);
});


test('device courses include Drinks and Sauce and sides and reject unknown values', () => {
  const store = fakeStore();
  for (const course of ['Drinks', 'Sauce and sides']) {
    saveLocalRecipe(store, { ...breakfast, name: course, course });
  }
  assert.deepEqual(loadLocalRecipes(store).map(({ course }) => course).sort(), ['Drinks', 'Sauce and sides']);
  assert.ok(validateLocalRecipe({ ...breakfast, course: 'drinks' }).errors.course);
});
