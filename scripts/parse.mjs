import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { sanitizeValue } from './privacy.mjs';

export const UNKNOWN = 'Not yet known';

export const EXPECTED_COUNTS = {
  total: 41,
  courses: {
    Breakfast: 18,
    Lunch: 6,
    Dinner: 13,
    Soup: 2,
    'Sauce and sides': 2,
  },
  statuses: {
    Suggested: 40,
    'Tried and liked': 1,
  },
};

const RECIPE_FIELDS = [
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

export function unwrapSource(raw) {
  let text = String(raw);
  text = text.replace(/<\/?cursor_untrusted_data[^>]*>/g, '');
  text = text.replace(/^Canvas "[^"]+"\s*\([^)]+\):\s*/m, '');
  return text.trim();
}

function skipWs(source, index) {
  let i = index;
  while (i < source.length) {
    const ch = source[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      const newline = source.indexOf('\n', i);
      i = newline === -1 ? source.length : newline + 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? source.length : end + 2;
      continue;
    }
    break;
  }
  return i;
}

function parseString(source, index) {
  const quote = source[index];
  if (quote !== '"' && quote !== "'" && quote !== '`') {
    throw new Error(`Expected string at ${index}`);
  }
  let i = index + 1;
  let value = '';
  while (i < source.length) {
    const ch = source[i];
    if (ch === '\\') {
      const next = source[i + 1];
      const escapes = {
        n: '\n',
        t: '\t',
        r: '\r',
        b: '\b',
        f: '\f',
        v: '\v',
        '\\': '\\',
        '"': '"',
        "'": "'",
        '`': '`',
        0: '\0',
      };
      if (next === 'u' && source[i + 2] === '{') {
        const close = source.indexOf('}', i + 3);
        value += String.fromCodePoint(Number.parseInt(source.slice(i + 3, close), 16));
        i = close + 1;
        continue;
      }
      if (next === 'u') {
        value += String.fromCharCode(Number.parseInt(source.slice(i + 2, i + 6), 16));
        i += 6;
        continue;
      }
      if (next === 'x') {
        value += String.fromCharCode(Number.parseInt(source.slice(i + 2, i + 4), 16));
        i += 4;
        continue;
      }
      value += escapes[next] ?? next;
      i += 2;
      continue;
    }
    if (ch === quote) return { value, index: i + 1 };
    value += ch;
    i += 1;
  }
  throw new Error(`Unterminated string at ${index}`);
}

function parseIdentifier(source, index) {
  const match = source.slice(index).match(/^[A-Za-z_$][\w$]*/);
  if (!match) throw new Error(`Expected identifier at ${index}`);
  return { value: match[0], index: index + match[0].length };
}

function parseNumber(source, index) {
  const match = source.slice(index).match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
  if (!match) throw new Error(`Expected number at ${index}`);
  return { value: Number(match[0]), index: index + match[0].length };
}

export function parseValue(source, start) {
  const index = skipWs(source, start);
  const ch = source[index];
  if (ch === '"' || ch === "'" || ch === '`') return parseString(source, index);
  if (ch === '[') return parseArray(source, index);
  if (ch === '{') return parseObject(source, index);
  if (ch === '-' || /\d/.test(ch)) return parseNumber(source, index);
  const ident = parseIdentifier(source, index);
  if (ident.value === 'UNKNOWN') return { value: null, index: ident.index, unknown: true };
  if (ident.value === 'true') return { value: true, index: ident.index };
  if (ident.value === 'false') return { value: false, index: ident.index };
  if (ident.value === 'null' || ident.value === 'undefined') return { value: null, index: ident.index };
  throw new Error(`Unexpected identifier ${ident.value} at ${index}`);
}

function parseArray(source, start) {
  let i = skipWs(source, start + 1);
  const value = [];
  if (source[i] === ']') return { value, index: i + 1 };
  while (i < source.length) {
    const item = parseValue(source, i);
    value.push(item.value);
    i = skipWs(source, item.index);
    if (source[i] === ',') {
      i = skipWs(source, i + 1);
      if (source[i] === ']') return { value, index: i + 1 };
      continue;
    }
    if (source[i] === ']') return { value, index: i + 1 };
    throw new Error(`Expected comma or ] in array at ${i}`);
  }
  throw new Error(`Unterminated array at ${start}`);
}

function parseObject(source, start) {
  let i = skipWs(source, start + 1);
  const value = {};
  if (source[i] === '}') return { value, index: i + 1 };
  while (i < source.length) {
    i = skipWs(source, i);
    let key;
    if (source[i] === '"' || source[i] === "'") {
      const parsed = parseString(source, i);
      key = parsed.value;
      i = parsed.index;
    } else {
      const ident = parseIdentifier(source, i);
      key = ident.value;
      i = ident.index;
    }
    i = skipWs(source, i);
    if (source[i] !== ':') throw new Error(`Expected colon after key ${key} at ${i}`);
    const parsed = parseValue(source, i + 1);
    value[key] = parsed.value;
    i = skipWs(source, parsed.index);
    if (source[i] === ',') {
      i = skipWs(source, i + 1);
      if (source[i] === '}') return { value, index: i + 1 };
      continue;
    }
    if (source[i] === '}') return { value, index: i + 1 };
    throw new Error(`Expected comma or } in object at ${i} (key ${key})`);
  }
  throw new Error(`Unterminated object at ${start}`);
}

function parseAfter(source, regex) {
  const match = regex.exec(source);
  if (!match) return null;
  return parseValue(source, match.index + match[0].length);
}

function unknownToNull(value) {
  if (value === UNKNOWN) return null;
  return value;
}

function slugify(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function normalizeRecipe(raw) {
  const recipe = {};
  for (const field of RECIPE_FIELDS) {
    if (field === 'ingredients') {
      recipe.ingredients = Array.isArray(raw.ingredients) ? raw.ingredients.map(String) : [];
      continue;
    }
    if (field === 'steps') {
      recipe.steps = Array.isArray(raw.steps)
        ? raw.steps.map((step) => ({
          title: unknownToNull(step.title) ?? '',
          detail: unknownToNull(step.detail) ?? '',
        }))
        : [];
      continue;
    }
    if (field === 'href' || field === 'hrefLabel') {
      recipe[field] = raw[field] == null ? null : unknownToNull(raw[field]);
      continue;
    }
    if (!(field in raw)) {
      if (['time', 'servings', 'cost', 'substitutions', 'storage', 'why', 'source'].includes(field)) {
        recipe[field] = null;
      }
      continue;
    }
    recipe[field] = unknownToNull(raw[field]);
  }
  if (raw.protein != null && raw.protein !== UNKNOWN) recipe.protein = raw.protein;
  return recipe;
}

function parseKitchen(source) {
  const kitchenStart = source.search(/<Section heading="Kitchen notes">/);
  if (kitchenStart === -1) return null;
  const slice = source.slice(kitchenStart, source.indexOf('</Section>', kitchenStart) + 10);
  const items = parseAfter(slice, /items=\{\s*/);
  if (!items) return null;
  const kitchen = {};
  for (const item of items.value) {
    if (item.label === 'Shop') kitchen.shop = unknownToNull(item.value);
    if (item.label === 'Food budget') kitchen.foodBudget = unknownToNull(item.value);
    if (item.label === 'Equipment') kitchen.equipment = unknownToNull(item.value);
    if (item.label === 'Meal-prep rhythm') kitchen.mealPrepRhythm = unknownToNull(item.value);
  }
  return kitchen;
}

function parseLikes(source) {
  const pros = parseAfter(source, /pros=\{\s*/);
  const cons = parseAfter(source, /cons=\{\s*/);
  return {
    likes: pros ? pros.value.map((item) => unknownToNull(item)).filter((item) => item != null) : [],
    dislikes: cons ? cons.value.map((item) => unknownToNull(item)).filter((item) => item != null) : [],
  };
}

function parseGrocery(source) {
  const start = source.search(/<Section heading="Grocery companion">/);
  const end = source.search(/<Section heading="Add a recipe">/);
  if (start === -1) return { note: null, departments: [], weekEstimates: [] };
  const slice = source.slice(start, end === -1 ? undefined : end);
  const noteMatch = slice.match(/<Text>\s*([\s\S]*?)\s*<\/Text>/);
  const note = noteMatch ? noteMatch[1].replace(/\s+/g, ' ').trim() : null;
  const departments = [];
  let weekEstimates = [];
  const sectionPattern = /<Section heading="([^"]+)">([\s\S]*?)<\/Section>/g;
  let match;
  while ((match = sectionPattern.exec(slice))) {
    const heading = match[1];
    if (heading === 'Grocery companion') continue;
    const items = parseAfter(match[2], /items=\{\s*/);
    const list = items ? items.value.map((item) => unknownToNull(item)).filter((item) => item != null) : [];
    if (heading === 'Week-level grocery estimates') {
      weekEstimates = list;
      continue;
    }
    departments.push({ id: slugify(heading), name: heading, items: list });
  }
  return { note, departments, weekEstimates };
}

function parseSourceUpdated(source) {
  const match = source.match(/recipes · updated ([A-Za-z]+ \d{1,2}, \d{4})/);
  if (!match) return null;
  const date = new Date(`${match[1]} UTC`);
  if (Number.isNaN(date.getTime())) return match[1];
  return date.toISOString().slice(0, 10);
}

export function countRecipes(recipes) {
  const courses = {};
  const statuses = {};
  for (const recipe of recipes) {
    courses[recipe.course] = (courses[recipe.course] || 0) + 1;
    statuses[recipe.status] = (statuses[recipe.status] || 0) + 1;
  }
  return { total: recipes.length, courses, statuses };
}

export function compareCounts(actual, expected = EXPECTED_COUNTS) {
  const mismatches = [];
  if (actual.total !== expected.total) {
    mismatches.push(`total ${actual.total} !== ${expected.total}`);
  }
  for (const [course, count] of Object.entries(expected.courses)) {
    if ((actual.courses[course] || 0) !== count) {
      mismatches.push(`course ${course} ${actual.courses[course] || 0} !== ${count}`);
    }
  }
  for (const [status, count] of Object.entries(expected.statuses)) {
    if ((actual.statuses[status] || 0) !== count) {
      mismatches.push(`status ${status} ${actual.statuses[status] || 0} !== ${count}`);
    }
  }
  for (const course of Object.keys(actual.courses)) {
    if (!(course in expected.courses)) mismatches.push(`unexpected course ${course}: ${actual.courses[course]}`);
  }
  return mismatches;
}

export function parsePageSource(raw, options = {}) {
  const source = unwrapSource(raw);
  const recipesValue = parseAfter(source, /const RECIPES(?::\s*Recipe\[\])?\s*=\s*/);
  if (!recipesValue || !Array.isArray(recipesValue.value)) {
    throw new Error('Could not find the RECIPES array in the Page source');
  }
  const recipes = recipesValue.value.map(normalizeRecipe);
  const { likes, dislikes } = parseLikes(source);
  const catalog = {
    name: 'My Kitchen',
    shortName: 'Kitchen',
    sourcePage: 'https://cursor.com/canvas/store-034aae02-b207-48f2-ade5-31c86b612f3a/6ae076a1-6301-4b9d-a785-2c67eb58ff94',
    sourceSnapshot: options.sourceSnapshot || null,
    sourceUpdated: parseSourceUpdated(source),
    kitchen: parseKitchen(source),
    likes,
    dislikes,
    grocery: parseGrocery(source),
    recipes,
  };
  return sanitizeValue(catalog);
}

export async function parseSnapshot(snapshotPath) {
  const raw = await readFile(snapshotPath, 'utf8');
  const catalog = parsePageSource(raw, { sourceSnapshot: basename(snapshotPath) });
  const counts = countRecipes(catalog.recipes);
  return { catalog, counts, mismatches: compareCounts(counts) };
}
