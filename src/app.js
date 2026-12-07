import { courses, filterRecipes, statuses } from './library.js';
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
let storageMessage = '';
let catalog;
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

function card(recipe) {
  return element('li', { class: 'card' }, element('a', { class: 'recipe-card', href: recipePath(recipe) },
    element('span', { class: 'course' }, recipe.course),
    element('span', { class: 'card-title' }, recipe.name),
    element('span', { class: 'card-meta' },
      element('span', {}, listed(recipe.time, 'Time')),
      element('span', { class: recipe.status === 'Tried and liked' ? 'liked' : 'status' }, recipe.status),
    ),
    flags(recipe),
  ), groceryToggle(recipe));
}

function library() {
  const search = element('input', {
    type: 'search', id: 'search', placeholder: 'Name, ingredient, or source', autocomplete: 'off',
  });
  search.value = filters.query;
  const count = element('p', { class: 'result-count', role: 'status' });
  const results = element('ul', { class: 'cards' });
  const empty = element('p', { class: 'panel' }, 'No recipes match your search and filters.');

  function update() {
    const matches = filterRecipes(catalog.recipes, filters);
    count.textContent = `${matches.length} of ${catalog.recipes.length} recipes`;
    results.replaceChildren(...matches.map(card));
    empty.hidden = matches.length > 0;
  }

  search.addEventListener('input', () => {
    filters.query = search.value;
    update();
  });

  function filterGroup(key, label, options) {
    const group = element('fieldset', {}, element('legend', {}, label));
    for (const option of options) {
      group.append(button(option, (event) => {
        filters[key] = option;
        group.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
        event.currentTarget.setAttribute('aria-pressed', 'true');
        update();
      }, { class: 'chip', 'aria-pressed': String(filters[key] === option) }));
    }
    return group;
  }

  update();
  return [
    element('h1', {}, 'Recipe library'),
    element('div', { class: 'filter-panel panel' },
      element('label', { for: 'search' }, 'Search recipes'), search,
      filterGroup('course', 'Course', courses),
      filterGroup('status', 'Status', statuses),
    ),
    count, empty, results,
  ];
}

function section(title, ...content) {
  return element('section', { class: 'panel recipe-section' }, element('h2', {}, title), content);
}

function detail(recipe) {
  const base = baseServings(recipe.servings);
  const ingredients = listed(recipe.ingredients, 'Ingredients');
  const method = listed(recipe.steps, 'Method');
  const servings = base ? recipe.servings : 'Servings not listed';
  const heading = element('div', { class: 'panel detail-heading' },
    element('div', { class: 'labels' }, element('span', { class: 'course' }, recipe.course),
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
  ];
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

function render({ focus = false } = {}) {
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
  const currentTab = ['#/grocery', '#/add'].includes(route) ? route : '#/';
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
    screen.replaceChildren(element('h1', {}, 'Add'), element('div', { class: 'panel placeholder' }, 'Coming in a later phase'));
  } else {
    screen.replaceChildren(...library());
  }
  screen.append(element('p', { class: 'storage-message', role: 'status' }, storageMessage));
  if (focus) {
    window.scrollTo(0, 0);
    const heading = screen.querySelector('h1');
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

try {
  const response = await fetch(new URL('../data/recipes.json', import.meta.url));
  if (!response.ok) throw new Error('Recipe catalog unavailable');
  catalog = await response.json();
  render();
  window.addEventListener('hashchange', () => render({ focus: true }));
} catch (error) {
  screen.replaceChildren(element('p', { role: 'alert' }, 'Could not load recipes. Reload to try again.'));
  console.error(error);
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(console.error);
}
