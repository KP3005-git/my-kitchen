import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { filterRecipes } from '../src/library.js';
import { listed } from '../src/recipe.js';
import { baseServings, scaleIngredient } from '../src/scale.js';
import { dislikeFlags } from '../src/flags.js';

const { recipes, dislikes } = JSON.parse(await readFile(new URL('../data/recipes.json', import.meta.url)));
const byId = (id) => recipes.find((recipe) => recipe.id === id);

test('the Library searches the catalog and combines course and status filters', () => {
  assert.deepEqual(filterRecipes(recipes), recipes);
  assert.deepEqual(filterRecipes(recipes, { course: 'Breakfast' }),
    recipes.filter(({ course }) => course === 'Breakfast'));
  assert.deepEqual(filterRecipes(recipes, { status: 'Tried and liked' }).map(({ id }) => id), ['oats-base']);
  assert.deepEqual(filterRecipes(recipes, { query: ' BANANA ' }).map(({ id }) => id),
    ['banana-donuts', 'oats-base', 'oats-banana-bread', 'yogurt-banana-eggs']);
  assert.deepEqual(filterRecipes(recipes, { query: 'banana', course: 'Dinner' }), []);
  assert(filterRecipes(recipes, { query: 'self-rising flour' }).includes(byId('banana-donuts')));
  assert(filterRecipes(recipes, { query: 'saved from tiktok' }).includes(byId('banana-donuts')));
});

test('unwritten times, ingredients and methods get explicit labels', () => {
  assert.equal(listed(null, 'Time'), 'Time not listed');
  assert.equal(listed([], 'Ingredients'), 'Ingredients not listed');
  assert.equal(listed([], 'Method'), 'Method not listed');
  assert.deepEqual(listed(['1 banana'], 'Ingredients'), ['1 banana']);
});

test('scaling uses the primary serving count and keeps ingredient quantities exact', () => {
  const base = baseServings(byId('banana-donuts').servings);
  assert.equal(base, 5);
  assert.equal(baseServings('1 lunch, or scale to 5'), 1);
  assert.equal(baseServings('5 lunches, Mon–Fri'), 5);
  assert.equal(baseServings('2 big servings'), 2);
  assert.equal(baseServings('5'), 5);
  assert.equal(baseServings('1 jar'), 1);
  assert.equal(baseServings('Mon–Thu dinners, week of Nov 16'), null);
  assert.equal(baseServings('1/2 cup'), null);
  assert.equal(baseServings(null), null);
  assert.equal(scaleIngredient('3/4 cup self-rising flour', base, 10), '1 1/2 cup self-rising flour');
  assert.equal(scaleIngredient('1 banana', base, 1), '1/5 banana');
  assert.equal(scaleIngredient('1–2 teaspoons mustard', 1, 2), '2–4 teaspoons mustard');
  assert.equal(scaleIngredient('About 1 1/2 cups rice', 2, 1), 'About 3/4 cups rice');
  assert.equal(scaleIngredient('A little melted butter', base, 10), 'A little melted butter');
});

test('dislike flags match recorded preferences and actual recipe text', () => {
  assert.deepEqual(dislikeFlags(byId('hot-honey'), dislikes), ['Spicy']);
  assert.deepEqual(dislikeFlags(byId('pot-pie-upgrade'), dislikes), ['Spicy', "Campbell's chicken pot pie soup"]);
  assert.deepEqual(dislikeFlags(byId('broccoli-cheese-upgrade'), dislikes), []);
  assert.deepEqual(dislikeFlags(byId('japanese-chicken-curry'), dislikes), []);
  assert.deepEqual(dislikeFlags(byId('hot-honey'), []), []);
});
