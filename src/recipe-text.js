import { findBlocked, sanitizeText } from '../scripts/privacy.mjs';

export function clean(value) {
  if (typeof value !== 'string') return null;
  const text = sanitizeText(value);
  return text && !findBlocked(text).length ? text : null;
}

export function safeLink(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    const decoded = decodeURIComponent(url.href);
    if (['http:', 'https:'].includes(url.protocol) &&
        !findBlocked(decoded).length && !findBlocked(url.href).length) return url.href;
  } catch {
    // Missing and invalid links are represented as unknown.
  }
  return null;
}
