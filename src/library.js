export const courses = ['All', 'Breakfast', 'Lunch', 'Dinner', 'Soup', 'Sauce and sides'];
export const statuses = ['All', 'Tried and liked', 'Suggested'];

export function filterRecipes(recipes, { query = '', course = 'All', status = 'All' } = {}) {
  const search = query.trim().toLowerCase();
  return recipes.filter((recipe) =>
    (course === 'All' || recipe.course === course) &&
    (status === 'All' || recipe.status === status) &&
    (!search || [recipe.name, ...(recipe.ingredients ?? []), recipe.source]
      .some((field) => field?.toLowerCase().includes(search))),
  );
}
