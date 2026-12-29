import { loadCookbookRecipes } from './cookbook-sheet.js';
import { deleteLocalRecipe, exportLocalRecipe, loadLocalRecipes, localKey, saveLocalRecipe } from './local-recipes.js';
import { setupInstallHint, setupWorkerUpdates } from './pwa.js';
import { loadBrowsing, recipesById, recordOpened, toggleFavorite } from './browsing.js';
import { categoryCounts, courses, filterRecipes, groupOvernightOats, mergeRecipes, matchingRecipe, statuses } from './library.js';
import { dislikeFlags } from './flags.js';
import { listed } from './recipe.js';
import { baseServings, scaleIngredient } from './scale.js';
import { buildGrocery, groceryItemText, groceryText, loadGrocery, saveGrocery, selectRecipe } from './grocery.js';

const screen = document.querySelector('#screen');
const tabs = [...document.querySelectorAll('.tabs a')];
const filters = { query: '', course: 'All', status: 'All' };
const servingCounts = new Map();
const deviceStore = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};
const groceryState = loadGrocery(deviceStore);
const browsing = loadBrowsing(deviceStore);
let favoritesOnly = false;
let storageMessage = '';
let catalog;
let catalogRecipes;
let localRecipes = [];
let localIds = new Set();
let localReadError = false;
let lastSavedId;
let refreshLibrary;

function refreshRecipes() {
  try {
    localRecipes = loadLocalRecipes(deviceStore);
    localReadError = false;
  } catch {
    localReadError = true;
  }
  catalog.recipes = mergeRecipes(catalogRecipes, localRecipes);
  localIds = new Set(catalog.recipes.slice(catalogRecipes.length).map(({ id }) => id));
}
let cookId;
let stepIndex = 0;
let wakeLock;
let wakeRequest = 0;

function element(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.append(...children.flat());
  return node;
}

function button(label, action, attributes = {}) {
  const node = element('button', { type: 'button', ...attributes }, label);
  node.addEventListener('click', action);
  return node;
}

function flags(recipe) {
  return dislikeFlags(recipe, catalog.dislikes).map((flag) => element('span', { class: 'flag' }, flag));
}

function recipePath(recipe) {
  return '#/recipe/' + encodeURIComponent(recipe.id);
}

function persistGrocery() {
  storageMessage = saveGrocery(deviceStore, groceryState)
    ? '' : 'Grocery changes could not be saved on this device.';
  screen.querySelector('.storage-message').textContent = storageMessage;
}

function groceryToggle(recipe, detail = false) {
  const toggle = button('', () => {
    if (groceryState.selections.has(recipe.id)) {
      groceryState.selections.delete(recipe.id);
    } else {
      selectRecipe(groceryState.selections, recipe, servingCounts.get(recipe.id));
    }
    persistGrocery();
    update();
  }, { class: detail ? 'grocery-toggle' : 'card-grocery' });

  function update() {
    const selected = groceryState.selections.has(recipe.id);
    const label = selected ? 'Remove from grocery' : 'Add to grocery';
    toggle.textContent = label;
    toggle.setAttribute('aria-label', `${label}: ${recipe.name}`);
    toggle.classList.toggle('primary', !selected);
  }

  update();
  return toggle;
}

function favoriteToggle(recipe) {
  const toggle = button('', () => {
    const { favorites, saved } = toggleFavorite(deviceStore, browsing.favorites, recipe.id);
    browsing.favorites = favorites;
    screen.querySelector('.favorite-message').textContent = saved ? '' : 'Favorites are only available for this session.';
    if (refreshLibrary) {
      const list = toggle.closest('.recipe-list');
      const index = [...list.querySelectorAll('.heart')].indexOf(toggle);
      refreshLibrary();
      const hearts = list.querySelectorAll('.heart');
      (hearts[index] ?? hearts[index - 1] ?? screen.querySelector('h1')).focus({ preventScroll: true });
    } else {
      update();
    }
  }, { class: 'heart' });

  function update() {
    const selected = browsing.favorites.includes(recipe.id);
    toggle.textContent = selected ? '♥' : '♡';
    toggle.setAttribute('aria-pressed', String(selected));
    toggle.setAttribute('aria-label', `${selected ? 'Remove from' : 'Add to'} favorites: ${recipe.name}`);
  }

  update();
  return toggle;
}

function card(recipe, compact = false) {
  const link = element('a', { class: 'recipe-card', href: recipePath(recipe) },
    element('span', { class: 'course' }, recipe.course),
    element('span', { class: 'card-title' }, recipe.name));
  if (!compact) {
    link.append(element('span', { class: 'card-meta' },
      element('span', {}, listed(recipe.time, 'Time')),
      element('span', { class: recipe.status === 'Tried and liked' ? 'liked' : 'status' }, recipe.status),
    ), ...flags(recipe));
  }
  const item = element('li', { class: 'card' }, link, favoriteToggle(recipe));
  if (!compact) item.append(groceryToggle(recipe));
  return item;
}

function displayRecipes(list, recipes, compact = false) {
  const expanded = list.querySelector('details[open]');
  const cards = [];
  for (const entry of groupOvernightOats(recipes, filters.query)) {
    if (!entry.flavors) {
      cards.push(card(entry, compact));
      continue;
    }
    const flavors = entry.flavors;
    const group = element('details', {},
      element('summary', { class: 'recipe-card' },
        element('span', { class: 'card-title' }, 'Overnight Oats'),
        element('span', { class: 'card-meta' }, flavors.length === 1 ? '1 flavor' : `${flavors.length} flavors`)),
      element('ul', { class: 'cards' }, flavors.map((recipe) => card(recipe, compact))));
    group.open = Boolean(expanded);
    cards.push(element('li', { class: 'oats' }, group));
  }
  list.replaceChildren(...cards);
}

const courseIcons = {
  Breakfast: 'M14 4C8 4 8 10 5 13S1 22 6 25s9 0 14 1 10-3 9-9-5-5-7-9Q19 3 14 4Z M21 16a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  Drinks: 'M6 10h20l-3 19H9Z M7 15q4-2 9 0t9 0 M17 13l4-9 6-2 M12 20h1m5 4h1',
  Lunch: 'M3 14C3 1 29 1 29 14Z M2 18q2-2 5 0t5 0 5 0 5 0 7 0 M4 22h10l4 3 4-3h6q0 6-5 6H9q-5 0-5-6Z M11 10l1-1m5 1 1-1m4 2h.5',
  Dinner: 'M4 22a12 12 0 0 1 24 0Z M2 26h28 M16 10V7m-2-1a2 2 0 1 1 4 0 2 2 0 1 1-4 0 M9 18q1-3 4-4',
  Soup: 'M2 15h28q-2 12-14 12T2 15Z M11 28h10 M10 11c-4-4 3-4 0-8m7 8c-4-4 3-4 0-8m7 8c-4-4 3-4 0-8',
  'Sauce and sides': 'M2 10q6 3 20 0 3 13-10 14Q8 14 2 10Z M23 13c8-9 10 4-2 6 M12 24l-3 3h11l-3-3 M10 7C8 5 12 2 12 2s4 5 0 6',
};

function courseIcon(course) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 32 32');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', courseIcons[course]);
  svg.append(path);
  return svg;
}

function library() {
  const search = element('input', {
    type: 'search', id: 'search', placeholder: 'Search recipes', autocomplete: 'off',
  });
  search.value = filters.query;
  const status = element('select', { id: 'status' }, statuses.map((value) => element('option', {}, value)));
  status.value = filters.status;
  const heading = element('h1', { tabindex: '-1' });
  const shortcut = button('Favorites', () => choose('All', true));
  const back = button('← All categories', () => choose('All'));
  const categories = element('div', { class: 'categories' });
  const favoriteList = element('ul', { class: 'recipe-list cards shelf' });
  const recentList = element('ul', { class: 'recipe-list cards shelf' });
  const favoriteRow = element('section', {}, element('h2', {}, 'Favorites'), favoriteList);
  const recentRow = element('section', {}, element('h2', {}, 'Recently opened'), recentList);
  const count = element('p', { class: 'result-count', role: 'status' });
  const results = element('ul', { class: 'recipe-list cards', id: 'results' });
  const empty = element('p', { class: 'panel' });

  function choose(course, favorites = false) {
    if (favorites || favoritesOnly) {
      filters.query = search.value = '';
      filters.status = status.value = 'All';
    }
    favoritesOnly = favorites;
    filters.course = course;
    update();
    window.scrollTo(0, 0);
    heading.focus({ preventScroll: true });
  }

  function update() {
    const home = filters.course === 'All' && !favoritesOnly;
    heading.textContent = favoritesOnly ? 'Favorites' : home ? 'Recipe library' : filters.course;
    back.hidden = home;
    shortcut.hidden = favoritesOnly;
    categories.hidden = !home || Boolean(filters.query.trim());
    categories.replaceChildren();
    const favorites = recipesById(catalog.recipes, browsing.favorites);
    for (const [course, total] of categoryCounts(catalog.recipes)) {
      categories.append(button([
        courseIcon(course),
        element('span', { class: 'card-title' }, course),
        element('span', { class: 'card-meta' }, total === 1 ? '1 recipe' : `${total} recipes`),
      ], () => choose(course), {
        class: 'category', 'aria-controls': 'results', 'aria-pressed': String(filters.course === course),
      }));
    }
    const recent = recipesById(catalog.recipes, browsing.recents);
    favoriteRow.hidden = categories.hidden || !favorites.length;
    recentRow.hidden = categories.hidden || !recent.length;
    displayRecipes(favoriteList, favoriteRow.hidden ? [] : favorites, true);
    displayRecipes(recentList, recentRow.hidden ? [] : recent, true);

    const source = favoritesOnly ? favorites : catalog.recipes;
    const matches = filterRecipes(source, filters);
    count.textContent = `${matches.length} of ${source.length} recipes`;
    displayRecipes(results, matches);
    empty.hidden = matches.length > 0;
    empty.textContent = favoritesOnly && !favorites.length ? 'Tap a heart to save a favorite.' :
      'No recipes match your search and filters.';
  }

  search.addEventListener('input', () => {
    filters.query = search.value;
    update();
  });
  status.addEventListener('change', () => {
    filters.status = status.value;
    update();
  });

  refreshLibrary = update;
  update();
  return [
    element('div', { class: 'library-heading' }, heading, shortcut), back,
    element('div', { class: 'filter-panel panel' },
      element('label', { for: 'search' }, 'Search recipes', search),
      element('label', { for: 'status' }, 'Status', status)),
    categories, favoriteRow, recentRow, count, empty, results,
  ];
}

function section(title, ...content) {
  return element('section', { class: 'panel recipe-section' }, element('h2', {}, title), content);
}

function detail(recipe) {
  browsing.recents = recordOpened(deviceStore, browsing.recents, recipe.id);
  const base = baseServings(recipe.servings);
  const ingredients = listed(recipe.ingredients, 'Ingredients');
  const method = listed(recipe.steps, 'Method');
  const servings = base ? recipe.servings : 'Servings not listed';
  const heading = element('div', { class: 'panel detail-heading' },
    element('div', { class: 'labels' }, favoriteToggle(recipe), element('span', { class: 'course' }, recipe.course),
      element('span', { class: recipe.status === 'Tried and liked' ? 'liked' : 'status' }, recipe.status)),
    element('h1', {}, recipe.name),
    element('dl', { class: 'facts' }, [
      ['Time', listed(recipe.time, 'Time')], ['Servings', servings], ['Cost', listed(recipe.cost, 'Cost')],
    ].map(([label, value]) => element('div', {}, element('dt', {}, label), element('dd', {}, value)))),
    flags(recipe),
    ...(Array.isArray(method) ? [
      element('a', { href: recipePath(recipe) + '/cook', class: 'primary' }, 'Start cooking', element('span', { 'aria-hidden': 'true' }, '→')),
    ] : []),
    groceryToggle(recipe, true),
  );

  const ingredientsSection = section('Ingredients');
  if (Array.isArray(ingredients)) {
    const list = element('ul', { class: 'ingredient-list' });
    let current = servingCounts.get(recipe.id) ?? groceryState.selections.get(recipe.id) ?? base;
    if (base) {
      const value = element('output', { 'aria-label': 'Servings' });
      const decrease = button('−', () => change(-1), { 'aria-label': 'Decrease servings' });
      const increase = button('+', () => change(1), { 'aria-label': 'Increase servings' });
      function change(delta) {
        current += delta;
        servingCounts.set(recipe.id, current);
        if (groceryState.selections.has(recipe.id)) {
          selectRecipe(groceryState.selections, recipe, current);
          persistGrocery();
        }
        update();
      }
      function update() {
        value.value = String(current);
        decrease.disabled = current <= 1;
        list.replaceChildren(...ingredients.map((line) => element('li', {}, scaleIngredient(line, base, current))));
      }
      ingredientsSection.append(element('div', { class: 'scaler' },
        element('span', {}, 'Scale servings'),
        element('div', { class: 'stepper' }, decrease, value, increase),
      ));
      update();
    } else {
      list.append(...ingredients.map((line) => element('li', {}, line)));
    }
    ingredientsSection.append(list);
  } else {
    ingredientsSection.append(element('p', {}, ingredients));
  }

  return [
    element('a', { href: '#/', class: 'back' }, '← Library'),
    heading,
    ...(localIds.has(recipe.id) ? [recipeExport(recipe)] : []),
    ingredientsSection,
    section('Method', Array.isArray(method) ?
      element('ol', { class: 'method-list' }, method.map(({ title, detail }) =>
        element('li', {}, element('strong', {}, title), detail ? element('p', {}, detail) : ''))) :
      element('p', {}, method)),
    section('Substitutions', element('p', {}, listed(recipe.substitutions, 'Substitutions'))),
    section('Storage', element('p', {}, listed(recipe.storage, 'Storage'))),
    section('Why', element('p', {}, listed(recipe.why, 'Why'))),
    section('Source', element('p', {}, listed(recipe.source, 'Source')),
      ...(recipe.href ? [element('a', { href: recipe.href }, recipe.hrefLabel || 'Open source')] : [])),
    ...(localIds.has(recipe.id) ? [section('Manage device recipe', localRecipeActions(recipe))] : []),
  ];
}

function recipeExport(recipe) {
  const status = element('p', { role: 'status', class: 'copy-status' });
  const fallback = element('textarea', { readonly: '', hidden: '', rows: '6' });
  const actions = element('div', { class: 'grocery-actions' });
  for (const [format, label, mime, extension] of [
    ['text', 'text', 'text/plain', 'txt'],
    ['json', 'JSON', 'application/json', 'json'],
  ]) {
    actions.append(button('Copy ' + label, async () => {
      const content = exportLocalRecipe(recipe, format);
      try {
        await navigator.clipboard.writeText(content);
        fallback.hidden = true;
        status.textContent = label === 'JSON' ? 'JSON copied.' : 'Recipe text copied.';
      } catch {
        status.textContent = 'Copy unavailable. Select and copy the recipe below.';
        fallback.setAttribute('aria-label', 'Recipe ' + label);
        fallback.value = content;
        fallback.hidden = false;
        fallback.focus();
        fallback.select();
      }
    }), button('Download ' + label, () => {
      const blob = new Blob([exportLocalRecipe(recipe, format)], { type: mime });
      const url = URL.createObjectURL(blob);
      element('a', { href: url, download: recipe.id + '.' + extension }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }));
  }
  return section('Export for Maria', actions, status, fallback);
}

function localRecipeActions(recipe) {
  return element('div', { class: 'grocery-actions' },
    element('a', { href: '#/add/' + encodeURIComponent(recipe.id), class: 'form-link' }, 'Edit recipe'),
    button('Delete recipe', () => {
      if (!window.confirm('Delete ' + recipe.name + ' from this device?')) return;
      try {
        deleteLocalRecipe(deviceStore, recipe.id);
        refreshRecipes();
      } catch {
        screen.querySelector('.storage-message').textContent = 'The recipe could not be deleted from this device.';
        return;
      }
      if (groceryState.selections.delete(recipe.id)) persistGrocery();
      servingCounts.delete(recipe.id);
      if (lastSavedId === recipe.id) lastSavedId = undefined;
      if (location.hash === '#/add') render({ focus: true });
      else location.hash = '#/add';
    }),
  );
}

function addRecipe(editing) {
  const isEdit = Boolean(editing);
  const form = element('form', { class: 'panel add-form', novalidate: '' });
  const fields = new Map();
  function field(key, label, { type = 'text', hint, rows, required = false } = {}) {
    const id = 'add-' + key;
    const control = key === 'course'
      ? element('select', { id, name: key }, ['', ...courses.slice(1)].map((course) =>
        element('option', { value: course }, course || 'Choose a course')))
      : rows ? element('textarea', { id, name: key, rows })
        : element('input', { id, name: key, type });
    if (required) control.required = true;
    const error = element('p', { id: id + '-error', class: 'field-error', hidden: '' });
    const description = hint ? element('p', { id: id + '-hint', class: 'field-hint' }, hint) : null;
    if (description) control.setAttribute('aria-describedby', description.id);
    let value = editing?.[key];
    if (key === 'ingredients') value = value?.join('\n');
    if (key === 'steps') value = value?.map(({ title }) => title).join('\n');
    control.value = value ?? '';
    fields.set(key, { control, error, description });
    return element('div', { class: 'add-field' },
      element('label', { for: id }, label), ...(description ? [description] : []), control, error);
  }

  const status = element('p', { role: 'status', class: 'field-error' });
  const submit = element('button', { type: 'submit', class: 'primary' }, isEdit ? 'Save changes' : 'Save recipe');
  form.append(
    element('p', {}, 'Enter a name, choose a course, and add at least one ingredient or step.'),
    field('name', 'Recipe name', { required: true }),
    field('course', 'Course', { required: true }),
    field('ingredients', 'Ingredients', { rows: 3, hint: 'One ingredient per line.' }),
    field('steps', 'Steps', { rows: 3, hint: 'One complete step per line.' }),
    element('div', { class: 'add-facts' }, field('time', 'Time'), field('servings', 'Servings')),
    field('substitutions', 'Substitutions', { rows: 2 }),
    field('storage', 'Storage', { rows: 2 }),
    field('why', 'Why', { rows: 2 }),
    field('href', 'Source link', { type: 'url' }),
    element('div', {}, status,
      element('div', { class: 'grocery-actions' }, submit,
        isEdit ? element('a', { href: recipePathForLocal(editing), class: 'form-link' }, 'Cancel') : '')),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    status.textContent = '';
    try {
      const { recipe, errors = {} } = saveLocalRecipe(deviceStore, {
        ...editing, ...Object.fromEntries(new FormData(form)),
      }, editing?.id);
      let firstInvalid;
      for (const [key, { control, error, description }] of fields) {
        const message = errors[key];
        error.textContent = message ?? '';
        error.hidden = !message;
        control.setAttribute('aria-invalid', String(Boolean(message)));
        const ids = [description?.id, message && error.id].filter(Boolean);
        if (ids.length) control.setAttribute('aria-describedby', ids.join(' '));
        else control.removeAttribute('aria-describedby');
        if (message) firstInvalid ??= control;
      }
      if (firstInvalid) {
        status.textContent = 'Check the highlighted fields before saving.';
        firstInvalid.focus();
        return;
      }
      refreshRecipes();
      lastSavedId = recipe.id;
      if (isEdit) history.replaceState(null, '', '#/add');
      render({ focus: true, saved: true });
    } catch {
      status.textContent = 'The recipe could not be saved on this device. Your entries are still here.';
    }
  });

  const saved = localRecipes.find(({ id }) => id === lastSavedId);
  const savedList = localRecipes.filter(({ id }) => id !== lastSavedId);
  return [
    element('h1', {}, isEdit ? 'Edit recipe' : 'Add recipe'),
    ...(isEdit ? [] : [
      ...(localReadError ? [element('p', { role: 'alert' }, 'Saved recipes could not be read from this device.')] : []),
      ...(saved ? [
        element('section', { class: 'panel recipe-section' },
          element('h2', { id: 'device-recipe-saved' }, 'Saved on this device'),
          element('a', { href: recipePathForLocal(saved) }, saved.name), localRecipeActions(saved)),
        recipeExport(saved),
      ] : []),
      ...(!localReadError && !localRecipes.length ?
        [element('p', { class: 'add-intro' }, 'No recipes added yet. Recipes you add here are saved on this device.')] : []),
      ...(savedList.length ? [section('Your device recipes', element('ul', { class: 'grocery-rows' },
        savedList.map((recipe) => element('li', {}, element('a', { href: recipePathForLocal(recipe) }, recipe.name),
          localRecipeActions(recipe)))))] : []),
    ]),
    form,
  ];
}

function recipePathForLocal(recipe) {
  return recipePath(matchingRecipe(catalogRecipes, recipe) ?? recipe);
}

function grocery() {
  const list = buildGrocery(catalog, groceryState);
  const title = element('h1', {}, 'Grocery');
  if (!list.recipes.length) {
    return [title, element('p', { class: 'panel' }, 'Add recipes from the Library or a recipe detail to build your grocery list.')];
  }

  function removeRecipe(id) {
    if (id) groceryState.selections.delete(id);
    else groceryState.selections.clear();
    persistGrocery();
    render({ focus: true });
  }

  const selected = section('Selected recipes',
    element('ul', { class: 'grocery-rows' }, list.recipes.map((recipe) =>
      element('li', { class: 'selected-recipe' },
        element('div', {}, element('a', { href: recipePath(recipe) }, recipe.name),
          recipe.selectedServings ? element('small', {}, `${recipe.selectedServings} ${recipe.selectedServings === 1 ? 'serving' : 'servings'}`) : '',
          recipe.ingredients?.some((line) => line.trim()) ? '' : element('small', {}, 'No ingredients listed')),
        button('Remove', () => removeRecipe(recipe.id), { 'aria-label': `Remove ${recipe.name}` }),
      ))),
  );
  const status = element('p', { role: 'status', class: 'copy-status' });
  const fallback = element('textarea', { 'aria-label': 'Grocery list text', readonly: '', hidden: '', rows: '6' });
  const copy = button('Copy list', async () => {
    const text = groceryText(buildGrocery(catalog, groceryState));
    try {
      await navigator.clipboard.writeText(text);
      fallback.hidden = true;
      status.textContent = 'List copied.';
    } catch {
      status.textContent = 'Copy unavailable. Select and copy the list below.';
      fallback.value = text;
      fallback.hidden = false;
      fallback.focus();
      fallback.select();
    }
  }, { class: 'primary' });
  selected.append(
    element('div', { class: 'grocery-actions' },
      ...(list.groups.length || list.staples.length ? [copy] : []),
      button('Clear recipes', () => removeRecipe()),
    ),
    status, fallback,
  );

  const groups = list.groups.map(({ name, items }) => section(name,
    element('ul', { class: 'grocery-rows' }, items.map((item) => element('li', {}, groceryItemText(item)))),
  ));

  const staples = section('Relevant staples', element('ul', { class: 'grocery-rows' },
    list.staples.map((staple) => {
      const checkbox = element('input', { type: 'checkbox', 'aria-label': `Already have it: ${staple.name}` });
      checkbox.checked = staple.owned;
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) groceryState.owned.add(staple.id);
        else groceryState.owned.delete(staple.id);
        persistGrocery();
        fallback.hidden = true;
        status.textContent = '';
      });
      return element('li', { class: 'staple' },
        element('strong', {}, staple.name),
        staple.tiers.map((tier) => element('p', { class: 'tier-note' }, tier)),
        element('label', {}, checkbox, 'Already have it'),
      );
    }),
  ));

  return [title, selected,
    ...(groups.length ? groups : [element('p', { class: 'panel recipe-section' }, 'No ingredients are listed for the selected recipes.')]),
    ...(list.staples.length ? [staples] : []),
  ];
}

async function acquireWakeLock() {
  if (!cookId || document.hidden || !navigator.wakeLock || wakeLock) return;
  const request = ++wakeRequest;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (request !== wakeRequest || !cookId || document.hidden) {
      await lock.release();
      return;
    }
    wakeLock = lock;
    lock.addEventListener('release', () => {
      if (wakeLock === lock) wakeLock = undefined;
    }, { once: true });
  } catch {
    // Cooking remains available if the browser declines the wake lock.
  }
}

function releaseWakeLock() {
  wakeRequest++;
  const lock = wakeLock;
  wakeLock = undefined;
  lock?.release().catch(() => {});
}

function cook(recipe) {
  const position = element('p', { class: 'course', role: 'status' });
  const progress = element('progress', { max: recipe.steps.length, 'aria-label': 'Cooking progress' });
  const title = element('h1', {});
  const instruction = element('p', { class: 'instruction' });
  const previous = button('← Previous', () => move(-1));
  const next = button('Next →', () => move(1), { class: 'primary' });

  function move(delta) {
    stepIndex += delta;
    const step = recipe.steps[stepIndex];
    position.textContent = `Step ${stepIndex + 1} of ${recipe.steps.length}`;
    progress.value = stepIndex + 1;
    title.textContent = step.title;
    instruction.textContent = step.detail ?? '';
    previous.disabled = stepIndex === 0;
    next.disabled = stepIndex === recipe.steps.length - 1;
  }

  move(0);
  return [
    element('a', { href: recipePath(recipe), class: 'back' }, '← Exit cook mode'),
    element('p', { class: 'cook-recipe' }, recipe.name),
    element('section', { class: 'panel cook-panel', 'aria-live': 'polite' },
      position, progress, title, instruction),
    element('div', { class: 'cook-controls' }, previous, next),
  ];
}

function resetLibrary() {
  favoritesOnly = false;
  filters.course = 'All';
  filters.query = '';
  filters.status = 'All';
}

function render({ focus = false, saved = false } = {}) {
  refreshLibrary = undefined;
  const route = location.hash || '#/';
  const path = route.match(/^#\/recipe\/([^/]+)(\/cook)?$/);
  const recipe = path && catalog.recipes.find(({ id }) => encodeURIComponent(id) === path[1]);
  const nextCookId = path?.[2] && recipe?.steps?.length ? recipe.id : undefined;
  if (cookId !== nextCookId) {
    releaseWakeLock();
    cookId = nextCookId;
    stepIndex = 0;
    void acquireWakeLock();
  }
  const editPath = route.match(/^#\/add\/([^/]+)$/);
  const editing = editPath && localRecipes.find(({ id }) => encodeURIComponent(id) === editPath[1]);
  const currentTab = editPath ? '#/add' : ['#/grocery', '#/add'].includes(route) ? route : '#/';
  if (currentTab !== '#/' && favoritesOnly) resetLibrary();
  for (const tab of tabs) {
    if (tab.getAttribute('href') === currentTab) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }

  if (recipe) {
    screen.replaceChildren(...(cookId ? cook(recipe) : detail(recipe)));
  } else if (path) {
    screen.replaceChildren(element('h1', {}, 'Recipe not found'), element('a', { href: '#/' }, 'Back to Library'));
  } else if (currentTab === '#/grocery') {
    screen.replaceChildren(...grocery());
  } else if (currentTab === '#/add') {
    screen.replaceChildren(...(editPath && !editing
      ? [element('h1', {}, 'Device recipe not found'), element('a', { href: '#/add' }, 'Back to Add')]
      : addRecipe(editing)));
  } else {
    screen.replaceChildren(...library());
  }
  screen.append(element('p', { class: 'favorite-message', role: 'status' }));
  screen.append(element('p', { class: 'storage-message', role: 'status' }, storageMessage));
  if (focus) {
    window.scrollTo(0, 0);
    const heading = (saved && screen.querySelector('#device-recipe-saved')) || screen.querySelector('h1');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseWakeLock();
  else void acquireWakeLock();
});
window.addEventListener('pagehide', releaseWakeLock);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) void acquireWakeLock();
});

setupInstallHint();
document.querySelector('.tabs a[href="#/"]').addEventListener('click', (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  // Keep course filters across tabs, but let a Library reselect go home.
  if (!event.currentTarget.hasAttribute('aria-current')) return;
  resetLibrary();
  if (location.hash === '#/') {
    event.preventDefault();
    render({ focus: true });
  }
});

document.querySelector('.skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  screen.focus();
});

try {
  const response = await fetch(new URL('../data/recipes.json', import.meta.url));
  if (!response.ok) throw new Error('Recipe catalog unavailable');
  catalog = await response.json();
  const refresh = loadCookbookRecipes(catalog.recipes, deviceStore, (recipes) => {
    const initial = !catalogRecipes;
    catalogRecipes = recipes;
    refreshRecipes();
    if (initial) {
      render({ focus: location.hash.startsWith('#/add') || location.hash.startsWith('#/recipe/local-') });
    } else if (refreshLibrary) {
      refreshLibrary();
    } else if (!screen.querySelector('form, .detail-heading, .cook-panel')) {
      render();
    }
  });
  refresh.catch(console.error);
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== localKey) return;
    refreshRecipes();
    if (!screen.querySelector('form')) render();
  });
  window.addEventListener('hashchange', () => render({ focus: true }));
} catch (error) {
  screen.replaceChildren(element('p', { role: 'alert' }, 'Could not load recipes. Reload to try again.'));
  console.error(error);
}

if ('serviceWorker' in navigator) {
  setupWorkerUpdates(navigator.serviceWorker).catch(console.error);
}
