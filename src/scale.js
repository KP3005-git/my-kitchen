export function baseServings(servings) {
  const match = servings?.trim().match(/^(?:about\s+)?([1-9]\d*)(?=$|\s+[a-z])/i);
  return match ? Number(match[1]) : null;
}

const amount = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)`;
export const quantity = new RegExp(String.raw`^(\s*(?:about\s+)?)(${amount})(?:(\s*(?:–|-|to)\s*)(${amount}))?(?=\s|$)`, 'i');

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

export function amountFraction(value) {
  const [whole, fraction] = value.includes(' ') ? value.split(/\s+/) : ['0', value];
  let [numerator, denominator] = fraction.split('/').map(Number);
  if (denominator === undefined) {
    denominator = 10 ** (fraction.split('.')[1]?.length ?? 0);
    numerator = Math.round(numerator * denominator);
  }
  return [Number(whole) * denominator + numerator, denominator];
}

export function formatAmount(numerator, denominator) {
  const divisor = gcd(numerator, denominator);
  numerator /= divisor;
  denominator /= divisor;
  const integer = Math.floor(numerator / denominator);
  const remainder = numerator % denominator;
  if (!remainder) return String(integer);
  return `${integer ? integer + ' ' : ''}${remainder}/${denominator}`;
}

function scaleAmount(value, base, servings) {
  const [numerator, denominator] = amountFraction(value);
  return denominator ? formatAmount(numerator * servings, denominator * base) : value;
}

export function scaleIngredient(ingredient, base, servings) {
  if (!Number.isSafeInteger(base) || base < 1 || !Number.isSafeInteger(servings) || servings < 1 || base === servings) {
    return ingredient;
  }
  return ingredient.replace(quantity, (_, prefix, first, separator, last) =>
    prefix + scaleAmount(first, base, servings) +
    (separator ? separator + scaleAmount(last, base, servings) : ''),
  );
}
