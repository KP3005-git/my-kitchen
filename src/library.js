export const courses = ['All', 'Breakfast', 'Drinks', 'Lunch', 'Dinner', 'Soup', 'Sauce and sides'];
export const localStatus = 'Added on this device';

export const statuses = ['All', 'Tried and liked', 'Suggested', localStatus];

export function categoryCounts(recipes) {
  const counts = new Map(courses.slice(1).map((course) => [course, 0]));
  for (const { course } of recipes) {
    if (counts.has(course)) counts.set(course, counts.get(course) + 1);
  }
  return counts;
}

export function groupOvernightOats(recipes, query = '') {
  if (query.trim()) return recipes;
  const entries = [];
  const flavors = [];
  for (const recipe of recipes) {
    if (/overnight oats/i.test(recipe.name)) {
      if (!flavors.length) entries.push({ flavors });
      flavors.push(recipe);
    } else {
      entries.push(recipe);
    }
  }
  return entries;
}

export function filterRecipes(recipes, { query = '', course = 'All', status = 'All' } = {}) {
  const search = query.trim().toLowerCase();
  return recipes.filter((recipe) =>
    (course === 'All' || recipe.course === course) &&
    (status === 'All' || recipe.status === status) &&
    (!search || [recipe.name, ...(recipe.ingredients ?? []), recipe.source]
      .some((field) => field?.toLowerCase().includes(search))),
  );
}

function nameKey(name) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function matchingRecipe(catalog, recipe) {
  return catalog.find(({ id }) => id === recipe.id) ??
    catalog.find(({ name }) => nameKey(name) === nameKey(recipe.name));
}

export function mergeRecipes(catalog, local) {
  return [...catalog, ...local.filter((recipe) => !matchingRecipe(catalog, recipe))];
}
