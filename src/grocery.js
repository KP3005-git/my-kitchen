import { amountFraction, baseServings, formatAmount, quantity, scaleIngredient } from './scale.js';
import { catalogStaples, ingredientDepartment, relevantStaples, words } from './grocery-staples.js';

const storageKey = 'my-kitchen:grocery';
const unitPattern = /^(cups?|teaspoons?|tsp|tablespoons?|tbsp|oz|ounces?|lb|pounds?|g|kg|ml|liters?|cloves?)\s+/i;
const unitAliases = { tsp: 'teaspoon', tbsp: 'tablespoon', ounce: 'oz', pound: 'lb' };

export function loadGrocery(store) {
  try {
    const state = JSON.parse(store.getItem(storageKey));
    return {
      selections: new Map(Array.isArray(state?.selections) ? state.selections : []),
      owned: new Set(Array.isArray(state?.owned) ? state.owned : []),
    };
  } catch {
    return { selections: new Map(), owned: new Set() };
  }
}

export function saveGrocery(store, { selections, owned }) {
  try {
    store.setItem(storageKey, JSON.stringify({ selections: [...selections], owned: [...owned] }));
    return true;
  } catch {
    return false;
  }
}

export function selectRecipe(selections, recipe, servings = baseServings(recipe.servings)) {
  selections.set(recipe.id, baseServings(recipe.servings) && Number.isSafeInteger(servings) && servings > 0
    ? servings : null);
}

function recipeLines(ingredients) {
  return (ingredients ?? []).filter((line) => line.trim()).flatMap((line) => {
    if (/^optional finish,.*?:/i.test(line)) {
      return line.split(': ')[1].split(' and ').map((item) => `Optional: ${item}`);
    }
    if (/^seasonings you had on hand that day:/i.test(line)) {
      return line.split(': ')[1].split(/,\s*(?:and\s+)?/);
    }
    return [line];
  });
}

function parseLine(line, base, servings) {
  const optional = /\boptional\b/i.test(line);
  const text = line.replace(/^optional:\s*/i, '').replace(/, optional\b\s*(?:—\s*)?/i, ' — ').trim()
    .replace(/\s+—$/, '');
  // Preserve alternatives and scale each explicitly quantified choice.
  const [first, ...alternatives] = text.split(/, or (?=(?:about )?\d)/i);
  const scaled = [first, ...alternatives].map((choice) => scaleIngredient(choice, base, servings)).join(', or ');
  const match = scaled.match(quantity);
  const body = match ? scaled.slice(match[0].length).trim() : scaled;
  const unitMatch = body.match(unitPattern);
  const unit = unitMatch ? words(unitMatch[1]) : '';
  const name = unitMatch ? body.slice(unitMatch[0].length) : body;
  const identity = words(name.split(/,|\s+—\s+|\s+\(/)[0]
    .replace(/^(?:a little|large|medium|small)\s+/i, ''));
  const bounds = match && [match[2], match[4]].filter(Boolean).map(amountFraction);
  return {
    name: name.replace(/^a little\s+/i, ''), identity, unit: unitAliases[unit] ?? unit,
    bounds: bounds?.every(([, denominator]) => denominator > 0) && !alternatives.length ? bounds : null,
    approximate: /about/i.test(match?.[1] ?? ''), optional,
    // Keep unrecognized quantities and compound alternatives intact.
    raw: match ? scaled : null,
  };
}

function addAmount([a, b], [c, d]) {
  return amountFraction(formatAmount(a * d + c * b, b * d));
}

export function groceryItemText(item) {
  let label = item.raw ?? item.name;
  if (item.bounds) {
    const amount = item.bounds.map(([n, d]) => formatAmount(n, d)).join('–');
    const plural = amount !== '1' && ['cup', 'teaspoon', 'tablespoon', 'clove', 'liter'].includes(item.unit);
    const unit = item.unit ? `${item.unit}${plural ? 's' : ''} ` : '';
    const name = !unit && amount !== '1'
      ? item.name.replace(/\b(banana|apple|egg|carrot|onion|tortilla|package|potato)(?=,|$)/i,
        (counted) => counted + (counted.toLowerCase() === 'potato' ? 'es' : 's'))
      : item.name;
    label = `${item.approximate ? 'About ' : ''}${amount} ${unit}${name}`;
  }
  return label + (item.optional ? ' (optional)' : '');
}

export function buildGrocery(catalog, { selections, owned }) {
  const departments = catalog.grocery.departments;
  const staples = catalogStaples(departments);
  const recipes = catalog.recipes.filter(({ id }) => selections.has(id)).map((recipe) => ({
    ...recipe, selectedServings: selections.get(recipe.id),
  }));
  const groups = [...departments, { id: 'other', name: 'Other' }].map(({ id, name }) => ({
    id, name, items: [],
  }));
  const items = new Map();

  for (const recipe of recipes) {
    const base = baseServings(recipe.servings);
    for (const line of recipeLines(recipe.ingredients)) {
      const item = parseLine(line, base, recipe.selectedServings);
      const key = JSON.stringify([item.identity, item.unit, item.optional, item.bounds ? 'amount' : item.raw]);
      const existing = items.get(key);
      if (existing && item.bounds) {
        const low = addAmount(existing.bounds[0], item.bounds[0]);
        const high = addAmount(existing.bounds.at(-1), item.bounds.at(-1));
        existing.bounds = low[0] === high[0] && low[1] === high[1] ? [low] : [low, high];
        existing.approximate ||= item.approximate;
      } else if (!existing) {
        items.set(key, item);
        const department = ingredientDepartment(item.identity, staples);
        groups.find(({ id }) => id === department).items.push(item);
      }
    }
  }
  return {
    recipes,
    groups: groups.filter(({ items }) => items.length),
    staples: relevantStaples(recipes, [...items.values()].map(({ name }) => name), staples)
      .map((staple) => ({ ...staple, owned: owned.has(staple.id) })),
  };
}

export function groceryText({ groups, staples }) {
  const blocks = groups.map(({ name, items }) => [name, ...items.map((item) => `- ${groceryItemText(item)}`)]);
  if (staples.length) {
    blocks.push(['Relevant staples', ...staples.map(({ name, tiers, owned }) =>
      `- ${name}${owned ? ' (already have it)' : ''}${tiers.length ? ` — ${tiers.join(' / ')}` : ''}`)]);
  }
  return blocks.map((lines) => lines.join('\n')).join('\n\n');
}
