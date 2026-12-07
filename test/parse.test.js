import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { countRecipes, parsePageSource, parseSnapshot, unwrapSource } from '../scripts/parse.mjs';
import { findBlockedIn } from '../scripts/privacy.mjs';

const fixturePath = join(fileURLToPath(new URL('./fixtures/mini-page.txt', import.meta.url)));

describe('unwrapSource', () => {
  it('strips ReadCanvas wrappers and the canvas header', () => {
    const wrapped = `<cursor_untrusted_data_redacted source="ReadCanvas">\n\nCanvas "Kaelen's Cookbook" (https://cursor.com/canvas/store-x/page-y):\n\nconst RECIPES = [];\n\n</cursor_untrusted_data_redacted>`;
    assert.equal(unwrapSource(wrapped), 'const RECIPES = [];');
  });
});

describe('parsePageSource', () => {
  it('extracts recipes, kitchen notes, likes, and grocery departments from a mini page', async () => {
    const raw = await readFile(fixturePath, 'utf8');
    const catalog = parsePageSource(raw, { sourceSnapshot: 'mini-page.txt' });

    assert.equal(catalog.name, 'My Kitchen');
    assert.equal(catalog.shortName, 'Kitchen');
    assert.equal(catalog.sourceSnapshot, 'mini-page.txt');
    assert.equal(catalog.sourceUpdated, '2026-12-06');
    assert.equal(catalog.recipes.length, 2);

    const donuts = catalog.recipes.find((recipe) => recipe.id === 'banana-donuts');
    assert.equal(donuts.name, '2-Ingredient Banana Donuts');
    assert.equal(donuts.status, 'Suggested');
    assert.equal(donuts.course, 'Breakfast');
    assert.equal(donuts.cost, null);
    assert.equal(donuts.substitutions, null);
    assert.equal(donuts.storage, null);
    assert.equal(donuts.href, 'https://www.tiktok.com/@timthetankofficial/video/7707453349410426143');
    assert.equal(donuts.hrefLabel, 'Watch on TikTok');
    assert.deepEqual(donuts.ingredients, ['1 banana', '3/4 cup self-rising flour']);
    assert.equal(donuts.steps.length, 1);
    assert.equal(donuts.steps[0].title, 'Mash the banana');
    assert.equal('protein' in donuts, false);

    const oats = catalog.recipes.find((recipe) => recipe.id === 'oats-base');
    assert.equal(oats.status, 'Tried and liked');
    assert.equal(oats.time, null);
    assert.equal(oats.servings, null);
    assert.equal(oats.cost, null);
    assert.equal(oats.href, null);
    assert.equal(oats.hrefLabel, null);
    assert.deepEqual(oats.steps, []);
    assert.doesNotMatch(oats.source, /\/cursor\/stores\//);
    assert.match(oats.source, /Loved Oct 18/);
    assert.equal(findBlockedIn(oats).length, 0);

    assert.equal(catalog.kitchen.shop, 'Walmart online pickup, Sundays');
    assert.match(catalog.kitchen.foodBudget, /\$75 target/);
    assert.match(catalog.kitchen.equipment, /Air fryer/);
    assert.match(catalog.kitchen.mealPrepRhythm, /overlapping ingredients/);

    assert.deepEqual(catalog.likes, [
      'Apple slices in overnight oats',
      'Mild, mostly Asian-style meals',
    ]);
    assert.equal(catalog.dislikes.length, 1);
    assert.match(catalog.dislikes[0], /Spicy food/);

    assert.equal(catalog.grocery.departments.length, 2);
    assert.equal(catalog.grocery.departments[0].id, 'produce');
    assert.equal(catalog.grocery.departments[0].items.length, 2);
    assert.equal(catalog.grocery.departments[1].name, 'Meat and eggs');
    assert.equal(catalog.grocery.weekEstimates.length, 1);
    assert.match(catalog.grocery.note, /Walmart pickup list/);

    const counts = countRecipes(catalog.recipes);
    assert.equal(counts.total, 2);
    assert.equal(counts.courses.Breakfast, 2);
    assert.equal(counts.statuses.Suggested, 1);
    assert.equal(counts.statuses['Tried and liked'], 1);
    assert.equal(findBlockedIn(catalog).length, 0);
    assert.doesNotMatch(JSON.stringify(catalog), /Not yet known/);
    assert.doesNotMatch(JSON.stringify(catalog), /\/cursor\/stores\//);
  });

  it('parses a wrapped snapshot path the same way', async () => {
    const inner = await readFile(fixturePath, 'utf8');
    const wrapped = `<cursor_untrusted_data_redacted source="ReadCanvas">\n\nCanvas "Kaelen's Cookbook" (https://example.com):\n\n${inner}\n\n</cursor_untrusted_data_redacted>`;
    const catalog = parsePageSource(wrapped);
    assert.equal(catalog.recipes.length, 2);
    assert.equal(catalog.recipes[0].id, 'banana-donuts');
  });
});

describe('parseSnapshot', () => {
  it('reads a fixture file and reports the snapshot name', async () => {
    const { catalog, counts } = await parseSnapshot(fixturePath);
    assert.equal(catalog.sourceSnapshot, 'mini-page.txt');
    assert.equal(counts.total, 2);
  });
});
