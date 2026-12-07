export function baseServings(servings) {
  const match = servings?.trim().match(/^(?:about\s+)?([1-9]\d*)(?=$|\s+[a-z])/i);
  return match ? Number(match[1]) : null;
}

const amount = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)`;
const quantity = new RegExp(String.raw`^(\s*(?:about\s+)?)(${amount})(?:(\s*(?:–|-|to)\s*)(${amount}))?(?=\s|$)`, 'i');

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

function scaleAmount(value, base, servings) {
  const [whole, fraction] = value.includes(' ') ? value.split(/\s+/) : ['0', value];
  let [numerator, denominator] = fraction.split('/').map(Number);
  if (denominator === undefined) {
    denominator = 10 ** (fraction.split('.')[1]?.length ?? 0);
    numerator = Math.round(numerator * denominator);
  }
  if (!denominator) return value;

  numerator = (Number(whole) * denominator + numerator) * servings;
  denominator *= base;
  const divisor = gcd(numerator, denominator);
  numerator /= divisor;
  denominator /= divisor;
  const integer = Math.floor(numerator / denominator);
  const remainder = numerator % denominator;
  if (!remainder) return String(integer);
  return `${integer ? integer + ' ' : ''}${remainder}/${denominator}`;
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
