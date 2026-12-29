import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBrowsing, recipesById, recordOpened, toggleFavorite } from '../src/browsing.js';
import { categoryCounts, groupOvernightOats } from '../src/library.js';

function fakeStore() {
  const data = new Map();
  return { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) };
}

test('category totals include all statuses and individual flavors, including zero-count courses', () => {
  const recipes = [
    { name: 'Apple overnight oats', course: 'Breakfast', status: 'Suggested' },
    { name: 'Berry overnight oats', course: 'Breakfast', status: 'Tried and liked' },
    { name: 'Tea', course: 'Drinks' },
  ];
  assert.deepEqual([...categoryCounts(recipes)], [
    ['Breakfast', 2], ['Drinks', 1], ['Lunch', 0], ['Dinner', 0], ['Soup', 0], ['Sauce and sides', 0],
  ]);
});

test('oats take the first matching position and preserve flavor order unless searching', () => {
  const recipes = ['Toast', 'Apple overnight oats', 'Coffee', 'OVERNIGHT OATS with berries'].map((name) => ({ name }));
  const [toast, apple, coffee, berry] = recipes;
  const grouped = groupOvernightOats(recipes, '  ');
  assert.deepEqual(grouped, [toast, { flavors: [apple, berry] }, coffee]);
  assert.equal(grouped[1].flavors.length, 2);
  assert.deepEqual(groupOvernightOats(recipes, 'oats'), recipes);
  assert.deepEqual(groupOvernightOats([toast, coffee]), [toast, coffee]);
});

test('favorite changes persist and missing recipes are ignored in saved order', () => {
  const store = fakeStore();
  const { favorites, saved } = toggleFavorite(store, [], 'apple');
  assert.equal(saved, true);
  toggleFavorite(store, favorites, 'pear');
  const loaded = loadBrowsing(store);
  assert.deepEqual(loaded.favorites, ['pear', 'apple']);
  const recipes = [{ id: 'apple' }, { id: 'pear' }];
  assert.deepEqual(recipesById(recipes, ['pear', 'gone', 'apple']), [recipes[1], recipes[0]]);
  toggleFavorite(store, loaded.favorites, 'pear');
  assert.deepEqual(loadBrowsing(store).favorites, ['apple']);
});

test('opening recipes moves repeat visits to the front and retains six unique ids', () => {
  const store = fakeStore();
  let recents = [];
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'd']) {
    recents = recordOpened(store, recents, id);
  }
  assert.deepEqual(loadBrowsing(store), { favorites: [], recents: ['d', 'g', 'f', 'e', 'c', 'b'] });
});

test('corrupt storage falls back safely and write failures keep session changes', () => {
  for (const value of ['{', 'null', '{}', '[false, 4, null, ""]']) {
    assert.deepEqual(loadBrowsing({ getItem: () => value }), { favorites: [], recents: [] });
  }
  const store = {
    getItem() { throw new Error('Access blocked'); },
    setItem() { throw new Error('Quota'); },
  };
  assert.deepEqual(loadBrowsing(store), { favorites: [], recents: [] });
  assert.deepEqual(toggleFavorite(store, [], 'apple'), { favorites: ['apple'], saved: false });
  assert.deepEqual(recordOpened(store, [], 'pear'), ['pear']);
});
