const favoritesKey = 'my-kitchen:favorites';
const recentsKey = 'my-kitchen:recents';
const recentLimit = 6;

function readIds(store, key) {
  try {
    const ids = JSON.parse(store.getItem(key));
    if (Array.isArray(ids)) {
      return [...new Set(ids.filter((id) => typeof id === 'string' && id.trim()))];
    }
  } catch {
    // The device may block storage or contain incomplete JSON.
  }
  return [];
}

export function loadBrowsing(store) {
  return {
    favorites: readIds(store, favoritesKey),
    recents: readIds(store, recentsKey).slice(0, recentLimit),
  };
}

function saveIds(store, key, ids) {
  try {
    store.setItem(key, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

export function toggleFavorite(store, favorites, id) {
  const next = favorites.includes(id) ? favorites.filter((item) => item !== id) : [id, ...favorites];
  return { favorites: next, saved: saveIds(store, favoritesKey, next) };
}

export function recordOpened(store, recents, id) {
  const next = [id, ...recents.filter((item) => item !== id)].slice(0, recentLimit);
  saveIds(store, recentsKey, next);
  return next;
}

export function recipesById(recipes, ids) {
  const catalog = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  return ids.map((id) => catalog.get(id)).filter(Boolean);
}
