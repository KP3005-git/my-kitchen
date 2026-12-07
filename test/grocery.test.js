import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildGrocery, groceryItemText, groceryText, loadGrocery, saveGrocery, selectRecipe } from '../src/grocery.js';
import { catalogStaples, ingredientDepartment } from '../src/grocery-staples.js';

const catalog = JSON.parse(readFileSync(new URL('../data/recipes.json', import.meta.url)));
const staples = catalogStaples(catalog.grocery.departments);

function recipe(id) {
  return catalog.recipes.find((recipe) => recipe.id === id);
}

function state() {
  return { selections: new Map(), owned: new Set() };
}

test('combines scaled fractions, ranges, and counts while keeping different units separate', () => {
  const extra = {
    id: 'test-recipe', name: 'Test recipe', servings: '2',
    ingredients: ['1 cup self-rising flour', '1/2 lb self-rising flour', '2 bananas', '1 teaspoon mustard', 'Seaweed'],
  };
  const grocery = state();
  selectRecipe(grocery.selections, recipe('banana-donuts'), 10);
  const donuts = buildGrocery(catalog, grocery);
  assert.ok(groceryText(donuts).includes('1 1/2 cups self-rising flour'));

  selectRecipe(grocery.selections, extra);
  selectRecipe(grocery.selections, recipe('pinwheels'));
  const { groups } = buildGrocery({ ...catalog, recipes: [...catalog.recipes, extra] }, grocery);
  assert.deepEqual(groups.map(({ name }) => name), [
    'Produce', 'Meat and eggs', 'Dairy', 'Bread and dry goods', 'Sauces, spices, and frozen', 'Other',
  ]);
  const lines = groups.flatMap(({ items }) => items.map(groceryItemText));
  for (const expected of [
    '2 1/2 cups self-rising flour', '1/2 lb self-rising flour', '4 bananas',
    '2–3 teaspoons mustard', 'melted butter (optional)', 'cinnamon sugar (optional)', 'Seaweed',
  ]) {
    assert.ok(lines.includes(expected), expected);
  }
});

test('quantities and serving counts stay unknown where the source leaves them open', () => {
  const grocery = state();
  selectRecipe(grocery.selections, recipe('honey-ginger-salmon'), 5);
  const salmon = buildGrocery(catalog, grocery);
  assert.equal(salmon.groups.length, 0);
  assert.equal(salmon.recipes[0].selectedServings, null);
  assert.ok(salmon.staples.some(({ name }) => name === 'Frozen salmon fillets'));
  selectRecipe(grocery.selections, recipe('yogurt-banana-eggs'));
  const list = buildGrocery(catalog, grocery);
  assert.equal(list.groups.find(({ id }) => id === 'dairy').items.map(groceryItemText)[0], 'Greek yogurt');
});

test('keeps relevant staples and remembers already-have marks across reloads', () => {
  const data = new Map();
  const store = { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) };
  const grocery = loadGrocery(store);
  selectRecipe(grocery.selections, recipe('banana-donuts'), 10);
  const donuts = buildGrocery(catalog, grocery);
  assert.deepEqual(donuts.staples.map(({ name }) => name),
    ['Bananas', 'Butter', 'Self-rising flour', 'Cinnamon sugar and vanilla']);
  const bananas = donuts.staples[0];
  assert.equal(bananas.owned, false);
  grocery.owned.add(bananas.id);
  assert.equal(saveGrocery(store, grocery), true);
  const saved = loadGrocery(store);
  assert.equal(saved.selections.get('banana-donuts'), 10);
  const restored = buildGrocery(catalog, saved);
  assert.equal(restored.staples[0].owned, true);
  assert.match(groceryText(restored), /Bananas \(already have it\)/);
  assert.equal(buildGrocery(catalog, { ...saved, selections: new Map() }).staples.length, 0);
});

test('uses the catalog before fallback keywords, with Other for unknown ingredients', () => {
  assert.equal(ingredientDepartment('frozen broccoli', staples), 'sauces-spices-and-frozen');
  assert.equal(ingredientDepartment('broccoli florets', staples), 'produce');
  assert.equal(ingredientDepartment('minced onion', staples), 'sauces-spices-and-frozen');
  assert.equal(ingredientDepartment('grated garlic', staples), 'produce');
  assert.equal(ingredientDepartment('ramen', staples), 'bread-and-dry-goods');
  assert.equal(ingredientDepartment('rice vinegar', staples), 'sauces-spices-and-frozen');
  assert.equal(ingredientDepartment('seaweed', staples), 'other');
});

test('tier data covers only the recorded catalog options', (t) => {
  const withTiers = staples.filter(({ tiers }) => tiers.length);
  assert.deepEqual(Object.fromEntries(withTiers.map(({ name, tiers }) => [name, tiers])), {
    Broccoli: ['Recorded option: frozen broccoli'],
    'Chicken thighs': ['Budget: chicken thighs (a budget-friendly cut in those plans)'],
    Salmon: ['Budget: frozen fillets'],
    'Burrito-size tortillas': ['Standard: regular tortillas', 'Upgraded alternative: specialty protein wraps'],
    'Frozen salmon fillets': ['Budget: frozen salmon fillets'],
  });
  for (const name of ['Milk or almond milk', 'Optional pinwheel extras: cooked bacon', 'Bananas']) {
    assert.deepEqual(staples.find((staple) => staple.name === name).tiers, []);
  }
  t.diagnostic(`Staples with tier data: ${withTiers.length}. Without tier data: ${staples.length - withTiers.length}.`);
});
