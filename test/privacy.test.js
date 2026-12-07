import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assertPublicSafe, findBlocked, sanitizeText } from '../scripts/privacy.mjs';

describe('sanitizeText', () => {
  it('strips store paths and staff or agent notes, but keeps recipe wording', () => {
    const cleaned = sanitizeText(
      'Loved Oct 18–19, 2026. Path /cursor/stores/store-example/recipes/ should be stripped. Tell Maria the recipe. SendToAgent to Jarvis. See staff report and the usage pool. Agent 8eaa22ca-7879-42b8-aca1-96aba364a229 left a question card.',
    );
    assert.doesNotMatch(cleaned, /\/cursor\/stores\//);
    assert.doesNotMatch(cleaned, /SendToAgent/i);
    assert.doesNotMatch(cleaned, /staff report/i);
    assert.doesNotMatch(cleaned, /usage pool/i);
    assert.doesNotMatch(cleaned, /question card/i);
    assert.doesNotMatch(cleaned, /8eaa22ca-7879-42b8-aca1-96aba364a229/i);
    assert.match(cleaned, /Tell Maria the recipe/);
    assert.match(cleaned, /Loved Oct 18/);
    assert.equal(findBlocked(cleaned).length, 0);
  });

  it('keeps ordinary kitchen wording that is not a process note', () => {
    const text = sanitizeText(
      'To add something, tell Maria the recipe, send a link, or say what you cooked and liked. Shop at Walmart online pickup, Sundays.',
    );
    assert.match(text, /tell Maria the recipe/);
    assert.match(text, /Walmart/);
    assert.equal(findBlocked(text).length, 0);
  });
});

describe('assertPublicSafe', () => {
  it('fails the build check when a blocked pattern is present', () => {
    assert.throws(
      () => assertPublicSafe({ recipes: [{ source: 'See /cursor/stores/store-x/file' }] }),
      /blocked patterns/,
    );
    assert.throws(
      () => assertPublicSafe({ notes: 'Pass this in a staff report tomorrow' }),
      /staff-report|blocked patterns/i,
    );
    assert.doesNotThrow(() => assertPublicSafe({
      recipes: [{ why: 'Tell Maria the recipe if you want it added.' }],
      likes: ['Apple slices in overnight oats'],
    }));
  });
});
