import { findBlocked } from '../scripts/privacy.mjs';
import { assertCatalogRecipes, catalogCourses, catalogStatuses, optionalRecipeText } from './catalog.js';
import { clean, safeLink } from './recipe-text.js';

export const sheetCacheKey = 'my-kitchen:sheet-recipes';
const sheetId = '18_kyko2rNOU5N5NB3B_6evgeubu5sYWvdAzIuPYk4vo';
const tabs = { recipes: 454529428, ingredients: 619280107, steps: 758710209 };
const timeout = 3500;

export function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let state = 'unquoted';
  text = text.replace(/^\uFEFF/, '');

  function endField() {
    row.push(field);
    field = '';
    state = 'unquoted';
  }

  function endRow() {
    endField();
    rows.push(row);
    row = [];
  }

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (state === 'quoted') {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        state = 'closed';
      } else {
        field += char;
      }
    } else if (char === ',') {
      endField();
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else if (char === '"' && state === 'unquoted' && !field) {
      state = 'quoted';
    } else if (char === '"' || state === 'closed') {
      throw new Error('Malformed CSV field');
    } else {
      field += char;
    }
  }
  if (state === 'quoted') throw new Error('Unclosed CSV quote');
  if (row.length || field || state === 'closed') endRow();
  return rows;
}

function tabRows(csv, columns) {
  const [header, ...rows] = parseCSV(csv);
  if (!header || new Set(header).size !== header.length ||
      !columns.every((column) => header.includes(column))) {
    throw new Error('Invalid cookbook CSV header');
  }
  return rows.filter((row) => row.length === header.length)
    .map((row) => Object.fromEntries(columns.map((column) => [column, row[header.indexOf(column)]])));
}

function groupRows(rows, valueOf) {
  const groups = new Map();
  for (const row of rows) {
    const id = row.recipe_id.trim();
    const order = row.order.trim() ? Number(row.order) : NaN;
    const value = valueOf(row);
    if (!id || !Number.isFinite(order) || !value) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push({ order, value });
  }
  for (const [id, group] of groups) {
    groups.set(id, group.sort((a, b) => a.order - b.order).map(({ value }) => value));
  }
  return groups;
}

export function buildSheetRecipes({ recipes, ingredients, steps }) {
  const recipeRows = tabRows(recipes, ['id', 'name', 'status', 'course', ...optionalRecipeText, 'href']);
  const ingredientGroups = groupRows(tabRows(ingredients, ['recipe_id', 'order', 'text']),
    (row) => clean(row.text));
  const stepGroups = groupRows(tabRows(steps, ['recipe_id', 'order', 'title', 'detail']), (row) => {
    const title = clean(row.title);
    return title ? { title, detail: clean(row.detail) } : null;
  });

  const ids = new Set();
  const result = [];
  for (const row of recipeRows) {
    const id = row.id.trim();
    const name = clean(row.name);
    const status = row.status.trim();
    const course = row.course.trim();
    if (!id || findBlocked(id).length || !name || ids.has(id) ||
        !catalogStatuses.includes(status) || !catalogCourses.includes(course)) continue;
    ids.add(id);
    result.push({
      id, name, status, course,
      ...Object.fromEntries(optionalRecipeText.map((field) => [field, clean(row[field])])),
      href: safeLink(row.href),
      ingredients: ingredientGroups.get(id) ?? [],
      steps: stepGroups.get(id) ?? [],
    });
  }
  assertCatalogRecipes(result);
  return result;
}

function cachedRecipes(store) {
  try {
    const recipes = JSON.parse(store.getItem(sheetCacheKey));
    assertCatalogRecipes(recipes);
    return recipes;
  } catch {
    return null;
  }
}

async function fetchSheetRecipes(fetcher) {
  const signal = AbortSignal.timeout(timeout);
  const csvs = await Promise.all(Object.entries(tabs).map(async ([tab, gid]) => {
    const response = await fetcher(
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`,
      { credentials: 'omit', cache: 'no-store', signal },
    );
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
      throw new Error('Cookbook CSV unavailable');
    }
    return [tab, await response.text()];
  }));
  return buildSheetRecipes(Object.fromEntries(csvs));
}

export async function loadCookbookRecipes(bundledRecipes, store, onRecipes, fetcher = fetch) {
  onRecipes(cachedRecipes(store) ?? bundledRecipes);

  let recipes;
  try {
    recipes = await fetchSheetRecipes(fetcher);
  } catch {
    return;
  }
  try {
    store.setItem(sheetCacheKey, JSON.stringify(recipes));
  } catch {
    // The live recipes are usable even when device storage is unavailable.
  }
  onRecipes(recipes);
}
