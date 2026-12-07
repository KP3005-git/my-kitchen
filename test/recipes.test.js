import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { EXPECTED_COUNTS, compareCounts, countRecipes } from '../scripts/parse.mjs';
import { findBlockedIn } from '../scripts/privacy.mjs';

const recipesPath = join(fileURLToPath(new URL('../data/recipes.json', import.meta.url)));

const REQUIRED = [
  'id',
  'name',
  'status',
  'course',
  'time',
  'servings',
  'cost',
  'ingredients',
  'steps',
  'substitutions',
  'storage',
  'why',
  'source',
  'href',
  'hrefLabel',
];

describe('committed recipes catalog', () => {
  it('matches the Dec 6 Page counts and stays public-safe', async () => {
    const catalog = JSON.parse(await readFile(recipesPath, 'utf8'));
    const counts = countRecipes(catalog.recipes);
    assert.deepEqual(compareCounts(counts), []);
    assert.equal(catalog.recipes.length, EXPECTED_COUNTS.total);
    assert.equal(counts.courses.Breakfast, 18);
    assert.equal(counts.courses.Dinner, 13);
    assert.equal(counts.courses.Lunch, 6);
    assert.equal(counts.courses.Soup, 2);
    assert.equal(counts.courses['Sauce and sides'], 2);
    assert.equal(counts.statuses.Suggested, 40);
    assert.equal(counts.statuses['Tried and liked'], 1);

    const ids = catalog.recipes.map((recipe) => recipe.id);
    assert.equal(new Set(ids).size, ids.length);

    for (const recipe of catalog.recipes) {
      for (const field of REQUIRED) {
        assert.ok(field in recipe, `${recipe.id} missing ${field}`);
      }
      assert.ok(Array.isArray(recipe.ingredients), `${recipe.id} ingredients`);
      assert.ok(Array.isArray(recipe.steps), `${recipe.id} steps`);
    }

    const donuts = catalog.recipes.find((recipe) => recipe.id === 'banana-donuts');
    assert.equal(donuts.name, '2-Ingredient Banana Donuts');
    assert.equal(donuts.course, 'Breakfast');
    assert.equal(donuts.status, 'Suggested');
    assert.equal(donuts.cost, null);
    assert.equal(donuts.substitutions, null);
    assert.equal(donuts.storage, null);
    assert.match(donuts.href, /tiktok.com/);
    assert.equal(donuts.hrefLabel, 'Watch on TikTok');
    assert.equal(donuts.ingredients.length, 3);
    assert.equal(donuts.steps.length, 5);
    assert.equal('protein' in donuts, false);

    const oats = catalog.recipes.find((recipe) => recipe.id === 'oats-base');
    assert.equal(oats.status, 'Tried and liked');
    assert.equal(oats.time, null);
    assert.equal(oats.servings, null);
    assert.equal(oats.cost, null);
    assert.deepEqual(oats.steps, []);

    const soup = catalog.recipes.find((recipe) => recipe.id === 'crockpot-potato-soup');
    assert.equal(soup.course, 'Dinner');
    assert.equal(soup.ingredients.length, 0);

    const pinwheels = catalog.recipes.find((recipe) => recipe.id === 'pinwheels');
    assert.match(pinwheels.substitutions, /Protein was first estimated at roughly 50/); 

    assert.equal(catalog.name, 'My Kitchen');
    assert.equal(catalog.shortName, 'Kitchen');
    assert.equal(catalog.sourceUpdated, '2026-12-06');
    assert.equal(catalog.likes.length, 6);
    assert.equal(catalog.dislikes.length, 2);
    assert.match(catalog.likes[0], /Apple slices/);
    assert.match(catalog.dislikes[0], /Spicy food/);
    assert.match(catalog.kitchen.shop, /Walmart/);
    assert.match(catalog.kitchen.equipment, /crock pot/i);
    assert.equal(catalog.grocery.departments.length, 5);
    assert.deepEqual(
      catalog.grocery.departments.map((department) => department.name),
      ['Produce', 'Meat and eggs', 'Dairy', 'Bread and dry goods', 'Sauces, spices, and frozen'],
    );
    assert.equal(catalog.grocery.weekEstimates.length, 5);
    assert.ok(catalog.grocery.departments.every((department) => department.items.length > 0));

    assert.equal(findBlockedIn(catalog).length, 0);
    assert.doesNotMatch(JSON.stringify(catalog), /Not yet known/);
    assert.doesNotMatch(JSON.stringify(catalog), /\/cursor\/stores\//);
    assert.doesNotMatch(JSON.stringify(catalog), /\/home\/box\//);
  });
});
