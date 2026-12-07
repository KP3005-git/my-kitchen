// Patterns that must never appear in the public catalog.
// Recipe text, likes/dislikes, and grocery notes from Maria's Page are allowed.
// Store paths and staff/agent process notes are not.

export const BLOCKED_PATTERNS = [
  { id: 'store-path', regex: /\/cursor\/stores\//i },
  { id: 'box-home-path', regex: /\/home\/box\//i },
  { id: 'agent-data-path', regex: /\/agent-data\//i },
  { id: 'send-to-agent', regex: /SendToAgent/i },
  { id: 'question-card', regex: /question card/i },
  { id: 'staff-report', regex: /staff[ -]?reports?/i },
  { id: 'usage-pool', regex: /usage pool/i },
  { id: 'chain-of-command', regex: /chain of command/i },
  { id: 'agent-uuid', regex: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i },
];

const STRIP_RULES = [
  /\/cursor\/stores\/[^\s)"']*/gi,
  /\/home\/box\/[^\s)"']*/gi,
  /\/agent-data\/[^\s)"']*/gi,
  /SendToAgent[^\n.]*/gi,
  /question card[^\n.]*/gi,
  /staff[ -]?reports?[^\n.]*/gi,
  /usage pool[^\n.]*/gi,
  /chain of command[^\n.]*/gi,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
];

export function findBlocked(text) {
  if (text == null) return [];
  const value = String(text);
  return BLOCKED_PATTERNS.filter((pattern) => pattern.regex.test(value)).map((pattern) => pattern.id);
}

export function findBlockedIn(value, path = 'root') {
  const hits = [];
  if (value == null) return hits;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    for (const id of findBlocked(value)) hits.push({ path, id, sample: String(value).slice(0, 160) });
    return hits;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => hits.push(...findBlockedIn(item, `${path}[${index}]`)));
    return hits;
  }
  if (typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      hits.push(...findBlockedIn(item, `${path}.${key}`));
    }
  }
  return hits;
}

export function assertPublicSafe(catalog) {
  const hits = findBlockedIn(catalog, 'catalog');
  if (hits.length) {
    const details = hits.map((hit) => `  ${hit.path}: ${hit.id} (${hit.sample})`).join('\n');
    const error = new Error(`Public catalog contains blocked patterns:\n${details}`);
    error.hits = hits;
    throw error;
  }
}

function tidy(text) {
  return text
    .replace(/\(\s*;\s*/g, '(')
    .replace(/\s*;\s*\)/g, ')')
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\s+,/g, ',')
    .replace(/,\s*,/g, ',')
    .replace(/;\s*;/g, ';')
    .replace(/\s+\./g, '.')
    .replace(/[;,:]+$/g, '')
    .trim();
}

export function sanitizeText(text) {
  if (text == null) return text;
  let result = String(text);
  for (const rule of STRIP_RULES) {
    result = result.replace(rule, '');
  }
  return tidy(result);
}

export function sanitizeValue(value) {
  if (value == null) return value;
  if (typeof value === 'string') return sanitizeText(value);
  if (Array.isArray(value)) return value.map(sanitizeValue);
  if (typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = sanitizeValue(item);
    return out;
  }
  return value;
}
