import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('app icons have the expected dimensions and RGB format', () => {
  for (const [name, size] of Object.entries({
    180: 180, 192: 192, 512: 512, 'maskable-512': 512, source: 1254,
  })) {
    const file = `icon-${name}.png`;
    const png = readFileSync(new URL(`../assets/${file}`, import.meta.url));
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', file);
    // PNG IHDR stores width, height, bit depth and color type (2 = RGB).
    assert.deepEqual(
      [png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]],
      [size, size, 8, 2], file,
    );
  }
});
