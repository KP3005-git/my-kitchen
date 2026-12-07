const soup = /Campbell['’]s chicken pot pie soup/i;
const spicy = /\b(?:crushed red pepper|red pepper flakes|cayenne|chili flakes|hot sauce|spicy(?: heat)?)\b/i;

export function dislikeFlags(recipe, dislikes) {
  const details = [
    recipe.name, ...(recipe.ingredients ?? []), recipe.substitutions, recipe.why,
    ...(recipe.steps ?? []).flatMap(({ title, detail }) => [title, detail]),
  ];
  const flags = [];
  if (dislikes.some((note) => /^spicy food\b/i.test(note)) && details.some((field) => spicy.test(field ?? ''))) {
    flags.push('Spicy');
  }
  if (dislikes.some((note) => soup.test(note)) && details.some((field) => soup.test(field ?? ''))) {
    flags.push("Campbell's chicken pot pie soup");
  }
  return flags;
}
