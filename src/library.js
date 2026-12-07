export const courses = ['All', 'Breakfast', 'Lunch', 'Dinner', 'Soup', 'Sauce and sides'];
export const localStatus = 'Added on this device';

export const statuses = ['All', 'Tried and liked', 'Suggested', localStatus];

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
