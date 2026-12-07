import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSnapshot } from './parse.mjs';
import { assertPublicSafe } from './privacy.mjs';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const defaultSnapshot = process.env.KITCHEN_SNAPSHOT
  || '/workspace/my-kitchen-notes/page-source.txt';
const outPath = process.env.KITCHEN_RECIPES || join(root, 'data/recipes.json');

export async function sync(snapshotPath = defaultSnapshot, recipesPath = outPath) {
  const { catalog, counts, mismatches } = await parseSnapshot(snapshotPath);
  assertPublicSafe(catalog);
  await mkdir(dirname(recipesPath), { recursive: true });
  await writeFile(recipesPath, `${JSON.stringify(catalog, null, 2)}\n`);
  return { catalog, counts, mismatches, recipesPath, snapshotPath };
}

function printCounts(counts, mismatches) {
  console.log('My Kitchen sync');
  console.log(`  recipes: ${counts.total}`);
  for (const [course, count] of Object.entries(counts.courses)) {
    console.log(`  ${course}: ${count}`);
  }
  for (const [status, count] of Object.entries(counts.statuses)) {
    console.log(`  ${status}: ${count}`);
  }
  if (mismatches.length) {
    console.log('  COUNT MISMATCHES:');
    for (const line of mismatches) console.log(`    ${line}`);
  } else {
    console.log('  counts match expected (41 recipes; 18 Breakfast, 13 Dinner, 6 Lunch, 2 Soup, 2 Sauce and sides; 40 Suggested, 1 Tried and liked).');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const snapshotPath = process.argv[2] || defaultSnapshot;
  sync(snapshotPath)
    .then(({ counts, mismatches, recipesPath, snapshotPath: path }) => {
      printCounts(counts, mismatches);
      console.log(`  wrote ${recipesPath}`);
      console.log(`  snapshot ${path}`);
      if (mismatches.length) process.exitCode = 1;
    })
    .catch((error) => {
      console.error(error.message || error);
      process.exitCode = 1;
    });
}
