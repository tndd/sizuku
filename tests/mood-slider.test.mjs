import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { moodSliderGradient, moodSliderColor } from '../lib/mood-slider.ts';
import { lightRatingColors, darkRatingColors } from '../lib/appearance.ts';

test('slider keeps solid rating centers and blends over 11% boundary windows', () => {
  assert.equal(
    moodSliderGradient,
    'linear-gradient(to right,var(--mood-1) 0% 7%,var(--mood-2) 18% 32%,var(--mood-3) 43% 57%,var(--mood-4) 68% 82%,var(--mood-5) 93% 100%)',
  );
  for (let rating = 1; rating <= 5; rating++) {
    assert.equal(moodSliderColor(rating), `var(--mood-${rating})`);
  }
  for (let rating = 1; rating <= 4; rating++) {
    assert.equal(
      moodSliderColor(rating + 0.5),
      `color-mix(in srgb,var(--mood-${rating}) 50%,var(--mood-${rating + 1}))`,
    );
  }
  assert.equal(moodSliderColor(0), 'var(--mood-1)');
  assert.equal(moodSliderColor(9), 'var(--mood-5)');
  assert.equal(moodSliderColor(NaN), 'var(--mood-3)');
});

test('unified rating colors drive both light and dark themes consistently', () => {
  assert.equal(lightRatingColors.length, 5);
  assert.equal(darkRatingColors.length, 5);
  const composer = readFileSync(new URL('../components/JournalComposer.tsx', import.meta.url), 'utf8');
  assert.match(composer, /'--mood-1':\s*colors\[0\]/);
  assert.match(composer, /'--mood-5':\s*colors\[4\]/);
});

test('popup entrance is 180ms fade plus 6px rise, reduced motion is immediate', () => {
  const css = readFileSync(new URL('../app/styles/journal.css', import.meta.url), 'utf8');
  assert.match(css, /animation:\s*mood-popover-enter 180ms cubic-bezier\(0?\.22,\s*1,\s*0?\.36,\s*1\) both/);
  assert.match(css, /@keyframes mood-popover-enter/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  const source = readFileSync(new URL('../components/JournalComposer.tsx', import.meta.url), 'utf8');
  assert.match(source, /background:\s*moodSliderColor\(value\)/);
  assert.match(source, /'--mood-gradient':\s*moodSliderGradient/);
});
