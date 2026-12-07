// The compound catalog headings need individual keywords for ingredient matching.
const stapleKeywords = {
  'Onion, carrots, and potatoes': ['onion', 'carrot', 'potato'],
  'Garlic and ginger': ['garlic', 'ginger'],
  'Chicken breast or deli chicken': ['chicken breast', 'deli chicken'],
  'Optional pinwheel extras: cooked bacon': ['bacon'],
  'Plain Greek yogurt': ['Greek yogurt'],
  'Milk or almond milk': ['milk', 'almond milk'],
  Cheddar: ['cheddar', 'Swiss'],
  'Old-fashioned oats': ['oats'],
  'Rice, including jasmine': ['rice'],
  'Mild Japanese curry roux, such as Golden Curry': ['curry roux', 'Golden Curry'],
  'Soy sauce, sesame oil, honey, mayo, and mustard': ['soy sauce', 'sesame oil', 'honey', 'mayo', 'mustard'],
  'Black pepper, steak seasoning, minced onion, garlic powder, crushed red pepper, and Worcestershire': [
    'black pepper', 'steak seasoning', 'minced onion', 'garlic powder', 'crushed red pepper',
    'red pepper flakes', 'Worcestershire',
  ],
  'Cinnamon sugar and vanilla': ['cinnamon sugar', 'vanilla'],
  'Frozen broccoli and frozen pineapple': ['frozen broccoli', 'frozen pineapple'],
};

const departmentKeywords = {
  'sauces-spices-and-frozen': ['sauce', 'seasoning', 'oil', 'vinegar', 'frozen', 'ground ginger'],
  produce: ['cabbage', 'vegetable', 'veggie', 'pineapple', 'green bean'],
  'meat-and-eggs': ['chicken', 'beef', 'turkey'],
  dairy: ['yogurt', 'cheese'],
  'bread-and-dry-goods': ['flour', 'ramen', 'noodle', 'sugar', 'curry roux'],
};

// Match catalog evidence before presenting any tier. Frozen broccoli is recorded
// as a form in the recipe, so its note carries no price claim.
export function stapleTiers(name, note) {
  if (name === 'Chicken thighs' && /budget-friendly cut/i.test(note)) {
    return ['Budget: chicken thighs (a budget-friendly cut in those plans)'];
  }
  if (name === 'Salmon' && /frozen fillets.*keeping cost down/i.test(note)) {
    return ['Budget: frozen fillets'];
  }
  if (name === 'Frozen salmon fillets' && /cost-saving option/i.test(note)) {
    return ['Budget: frozen salmon fillets'];
  }
  if (name === 'Burrito-size tortillas' && /regular tortillas, not specialty protein wraps/i.test(note)) {
    return ['Standard: regular tortillas', 'Upgraded alternative: specialty protein wraps'];
  }
  if (name === 'Broccoli' && /frozen is already in that recipe/i.test(note)) {
    return ['Recorded option: frozen broccoli'];
  }
  return [];
}

export function words(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/)
    .map((word) => ({ potatoes: 'potato', tomatoes: 'tomato' })[word] ??
      word.replace(/([^s])s$/, '$1')).join(' ');
}

function contains(text, phrase) {
  return ` ${text} `.includes(` ${phrase} `);
}

export function catalogStaples(departments) {
  return departments.flatMap(({ id, items }) => items.map((item) => {
    const [name, note = ''] = item.split(' — ', 2);
    return {
      id: `${id}:${name}`, department: id, name, note,
      keywords: (stapleKeywords[name] ?? [name]).map(words),
      tiers: stapleTiers(name, note),
    };
  }));
}

export function matchingStaples(name, staples) {
  const normalized = words(name);
  return staples.map((staple) => ({
    staple,
    score: Math.max(0, ...staple.keywords.filter((key) => {
      if (key === 'rice' && contains(normalized, 'rice vinegar')) return false;
      if (key === 'ginger' && contains(normalized, 'ground ginger')) return false;
      return contains(normalized, key);
    }).map((key) => key.length)),
  })).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).map(({ staple }) => staple);
}

export function ingredientDepartment(name, staples) {
  const match = matchingStaples(name, staples)[0];
  const normalized = words(name);
  return match?.department ?? Object.entries(departmentKeywords)
    .find(([, keys]) => keys.some((key) => contains(normalized, words(key))))?.[0] ?? 'other';
}

export function relevantStaples(recipes, names, staples) {
  const mentioned = new Set(names.flatMap((name) => matchingStaples(name, staples)));
  for (const recipe of recipes) {
    // Recipe titles can identify staples even where the ingredient list is missing.
    // Match the catalog's descriptions too, e.g. a pinwheel variation with bacon.
    for (const staple of staples) {
      if (contains(words(staple.note), words(recipe.name)) ||
          (recipe.id === 'pinwheels' && /\bpinwheel/i.test(staple.name + ' ' + staple.note)) ||
          (recipe.id === 'honey-ginger-salmon' && /salmon/i.test(staple.name))) {
        mentioned.add(staple);
      }
    }
    if (!recipe.ingredients?.length && !/\bsoup\b/i.test(recipe.name)) {
      for (const staple of matchingStaples(recipe.name, staples)) mentioned.add(staple);
    }
  }
  return staples.filter((staple) => mentioned.has(staple));
}
