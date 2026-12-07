export function listed(value, label) {
  if (Array.isArray(value)) return value.length ? value : `${label} not listed`;
  return value?.trim() ? value : `${label} not listed`;
}
