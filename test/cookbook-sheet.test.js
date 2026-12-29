import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { findBlockedIn } from '../scripts/privacy.mjs';
import { assertCatalogRecipes } from '../src/catalog.js';
import { buildSheetRecipes, loadCookbookRecipes, parseCSV, sheetCacheKey } from '../src/cookbook-sheet.js';
import { mergeRecipes } from '../src/library.js';
import { loadLocalRecipes, saveLocalRecipe } from '../src/local-recipes.js';

const { recipes: bundled } = JSON.parse(await readFile(new URL('../data/recipes.json', import.meta.url)));
const gids = { recipes: '454529428', ingredients: '619280107', steps: '758710209' };
const fixtures = Object.fromEntries(await Promise.all(Object.keys(gids).map(async (tab) =>
  [tab, await readFile(new URL(`fixtures/${tab}.csv`, import.meta.url), 'utf8')],
)));
const live = buildSheetRecipes(fixtures);

function fakeStore() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

function fixtureFetch(url) {
  const gid = new URL(url).searchParams.get('gid');
  const tab = Object.keys(gids).find((name) => gids[name] === gid);
  return new Response(fixtures[tab], { headers: { 'Content-Type': 'text/csv' } });
}

const recipesHeader = fixtures.recipes.split(/\r?\n/, 1)[0];
const recipeRow = (id, name, status = 'Suggested', course = 'Breakfast') =>
  [id, name, status, course, '', '', '', '', '', '', '', '', ''].join(',');

test('CSV handles quoted commas, escaped quotes, multiline fields, BOM, and empty cells', () => {
  assert.deepEqual(parseCSV('\uFEFFid,name,detail\r\n1,"Pear, ripe","Slice ""thin"".\r\nServe."\r\n2,,""'),
    [['id', 'name', 'detail'], ['1', 'Pear, ripe', 'Slice "thin".\r\nServe.'], ['2', '', '']]);
  assert.deepEqual(parseCSV('a,b,\n'), [['a', 'b', '']]);
  assert.throws(() => parseCSV('a,"open'), /Unclosed CSV quote/);
});

test('the three exports build 44 recipes in the sheet order with bundled recipe shapes', () => {
  assert.equal(live.length, 44);
  assert.deepEqual(live.map(({ id }) => id), parseCSV(fixtures.recipes).slice(1).map(([id]) => id));
  assert.deepEqual(Object.keys(live[0]).sort(), Object.keys(bundled[0]).sort());
  assert.equal(live[0].cost, null);
  for (const [id, ingredientCount, stepCount] of [
    ['dragon-fruit-smoothie', 7, 3], ['basic-milkshake', 3, 4], ['biscoff-milkshake', 6, 4],
  ]) {
    const recipe = live.find((entry) => entry.id === id);
    assert.equal(recipe.ingredients.length, ingredientCount);
    assert.equal(recipe.steps.length, stepCount);
  }
});

test('assembly skips invalid rows and sorts child rows by numeric order', () => {
  const recipes = buildSheetRecipes({
    recipes: [
      recipesHeader,
      recipeRow('', 'No ID'),
      recipeRow('no-name', ''),
      recipeRow('bad-status', 'Bad status', 'All'),
      recipeRow('bad-course', 'Bad course', 'Suggested', 'Dessert'),
      recipeRow('pear', 'Pear'),
      recipeRow('pear', 'Duplicate pear'),
      recipeRow('apple', 'Apple'),
    ].join('\n'),
    ingredients: 'recipe_id,order,text\napple,10,Apple\npear,1,Pear\napple,2,Sugar\napple,,Unknown order\nother,1,Salt',
    steps: 'recipe_id,order,title,detail\napple,10,Serve,\napple,2,Slice,Slice thinly\napple,0,,Missing title',
  });
  assert.deepEqual(recipes.map(({ id, name }) => [id, name]), [['pear', 'Pear'], ['apple', 'Apple']]);
  assert.deepEqual(recipes[0].steps, []);
  assert.deepEqual(recipes[1].ingredients, ['Sugar', 'Apple']);
  assert.deepEqual(recipes[1].steps, [
    { title: 'Slice', detail: 'Slice thinly' }, { title: 'Serve', detail: null },
  ]);
});

test('applies the shared privacy rules to every part of a sheet recipe', () => {
  const recipes = buildSheetRecipes({
    recipes: [
      recipesHeader,
      recipeRow('/home/box/private', 'Private id'),
      recipeRow('private-name', 'SendToAgent someone'),
      'oats,Oats /cursor/stores/private,Suggested,Breakfast,,,,Staff report on oats,,Easy /home/box/private,,https://example.com/%63ursor/stores/private,',
      'soup,Soup,Suggested,Soup,,,,,,,,javascript:alert(1),',
    ].join('\n'),
    ingredients: 'recipe_id,order,text\noats,1,1 cup oats /agent-data/private\noats,2,Usage pool note',
    steps: 'recipe_id,order,title,detail\noats,1,Mix,Stir well. Question card private note\noats,2,Staff report,Private',
  });
  assert.deepEqual(recipes.map(({ id }) => id), ['oats', 'soup']);
  const [oats, soup] = recipes;
  assert.equal(oats.name, 'Oats');
  assert.equal(oats.why, 'Easy');
  assert.equal(oats.substitutions, null);
  assert.equal(oats.href, null);
  assert.equal(soup.href, null);
  assert.deepEqual(oats.ingredients, ['1 cup oats']);
  assert.deepEqual(oats.steps, [{ title: 'Mix', detail: 'Stir well.' }]);
  assert.deepEqual(findBlockedIn(recipes), []);
});

test('publishes the bundled recipes immediately, then validates and caches a live refresh', async () => {
  const store = fakeStore();
  const updates = [];
  const requests = [];
  const load = loadCookbookRecipes(bundled, store, (recipes) => updates.push(recipes), (url, options) => {
    const request = new URL(url);
    assert.equal(request.origin + request.pathname,
      'https://docs.google.com/spreadsheets/d/18_kyko2rNOU5N5NB3B_6evgeubu5sYWvdAzIuPYk4vo/export');
    assert.equal(request.searchParams.get('format'), 'csv');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'no-store');
    assert.ok(options.signal instanceof AbortSignal);
    requests.push(request.searchParams.get('gid'));
    return fixtureFetch(url);
  });

  assert.deepEqual(updates, [bundled]);
  assert.equal(store.getItem(sheetCacheKey), null);
  await load;
  assert.deepEqual(requests.sort(), Object.values(gids).sort());
  assert.deepEqual(updates, [bundled, live]);
  assert.deepEqual(JSON.parse(store.getItem(sheetCacheKey)), live);
});

test('failed refreshes prefer last good cache and preserve it', async () => {
  const store = fakeStore();
  const saved = JSON.stringify(live);
  store.setItem(sheetCacheKey, saved);
  for (const fail of [
    () => { throw new TypeError('Offline'); },
    () => new Response('', { status: 401 }),
    () => new Response('<html>Sign in</html>', { headers: { 'Content-Type': 'text/html' } }),
    () => new Response('<html>Sign in</html>'),
    () => new Response(''),
    () => new Response(`${recipesHeader}\n${recipeRow('', 'No ID')}`),
  ]) {
    const updates = [];
    await loadCookbookRecipes(bundled, store, (recipes) => updates.push(recipes), (url) =>
      url.endsWith(gids.recipes) ? fail() : fixtureFetch(url));
    assert.deepEqual(updates, [live]);
    assert.equal(store.getItem(sheetCacheKey), saved);
  }
});

test('falls back to bundled data when the cache is missing, invalid, or unsafe', async () => {
  for (const cache of [null, 'not JSON', '[]', JSON.stringify([
    { ...live[0], source: '/home/box/private' },
  ])]) {
    const updates = [];
    const store = fakeStore();
    store.setItem(sheetCacheKey, cache);
    await loadCookbookRecipes(bundled, store, (recipes) => updates.push(recipes), () =>
      new Response('', { status: 401 }));
    assert.deepEqual(updates, [bundled]);
  }
});

test('device recipes stay after the catalog across bundled, live, and cached loads', async () => {
  const store = fakeStore();
  const { recipe: local } = saveLocalRecipe(store, {
    name: 'Lemon oats', course: 'Breakfast', ingredients: '1 cup oats',
  });
  const updates = [];
  const render = (recipes) => updates.push(mergeRecipes(recipes, loadLocalRecipes(store)));
  await loadCookbookRecipes(bundled, store, render, fixtureFetch);
  await loadCookbookRecipes(bundled, store, render, () => new Response('', { status: 401 }));
  assert.deepEqual(updates, [[...bundled, local], [...live, local], [...live, local]]);
  assert.deepEqual(loadLocalRecipes(store), [local]);
});

test('build validation accepts both catalog sizes and rejects empty, duplicate or invalid catalogs', () => {
  assert.doesNotThrow(() => assertCatalogRecipes(bundled));
  assert.doesNotThrow(() => assertCatalogRecipes(live));
  assert.throws(() => assertCatalogRecipes([]), /no recipes/);
  assert.throws(() => assertCatalogRecipes([live[0], live[0]]), /duplicate recipe ids/);
  assert.throws(() => assertCatalogRecipes([{ ...live[0], ingredients: null }]), /invalid recipe structure/);
  assert.throws(() => assertCatalogRecipes([{ ...live[0], steps: [{ title: 'Mix' }] }]), /invalid recipe structure/);
});

test('catalog and sheet accept Drinks and Sauce and sides with exact trimmed sheet courses', () => {
  const recipes = buildSheetRecipes({
    ...fixtures,
    recipes: [
      recipesHeader,
      recipeRow('tea', 'Tea', 'Suggested', ' Drinks '),
      recipeRow('sauce', 'Sauce', 'Suggested', 'Sauce and sides'),
      recipeRow('invalid', 'Invalid', 'Suggested', 'drinks'),
      recipeRow('unknown', 'Unknown', 'Suggested', 'Dessert'),
    ].join('\n'),
  });
  assert.deepEqual(recipes.map(({ course }) => course), ['Drinks', 'Sauce and sides']);
  assert.doesNotThrow(() => assertCatalogRecipes(recipes));
  assert.throws(() => assertCatalogRecipes([{ ...bundled[0], course: 'Dessert' }]));
});
