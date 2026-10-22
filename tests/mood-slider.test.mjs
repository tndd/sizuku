import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {moodSliderGradient,moodSliderColor} from '../lib/mood-slider.ts';
import {lightRatingColors,darkRatingColors} from '../lib/appearance.ts';

test('B keeps solid rating centers and blends over 11% boundary windows',()=>{
 assert.equal(moodSliderGradient,'linear-gradient(to right,var(--mood-1) 0% 7%,var(--mood-2) 18% 32%,var(--mood-3) 43% 57%,var(--mood-4) 68% 82%,var(--mood-5) 93% 100%)');
 for(let rating=1;rating<=5;rating++)assert.equal(moodSliderColor(rating),`var(--mood-${rating})`);
 for(let rating=1;rating<=4;rating++)assert.equal(moodSliderColor(rating+.5),`color-mix(in srgb,var(--mood-${rating}) 50%,var(--mood-${rating+1}))`);
 assert.equal(moodSliderColor(0),'var(--mood-1)');assert.equal(moodSliderColor(9),'var(--mood-5)');assert.equal(moodSliderColor(NaN),'var(--mood-3)');
});
test('approved light/dark B colors are confined to popup, not saved rating indicators',()=>{
 const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
 assert.ok(css.includes('.composer-actions .dial-popover{--mood-1:#EE536B;--mood-2:#EDCB66;--mood-3:#D7DADC;--mood-4:#78D6A6;--mood-5:#4299EF;'));
 assert.ok(css.includes('html[data-theme=dark] .composer-actions .dial-popover{--mood-1:#F67588;--mood-2:#DEBF65;--mood-3:#A8B0AD;--mood-4:#72CCA6;--mood-5:#62AEF5}'));
 assert.deepEqual(lightRatingColors,['#FFA0AA','#FFE069','#E1E1E1','#86FFB5','#87C5FF']);
 assert.deepEqual(darkRatingColors,['#DA7A85','#D0B03F','#A1A1A1','#59B488','#5FA7D6']);
});
test('popup entrance is 180ms fade plus 6px rise, reduced motion is immediate',()=>{
 const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
 assert.ok(css.includes('animation:mood-popover-enter 180ms cubic-bezier(.22,1,.36,1) both'));
 assert.ok(css.includes('@keyframes mood-popover-enter{from{opacity:0;transform:translate(-50%,6px)}to{opacity:1;transform:translate(-50%,0)}}'));
 assert.ok(css.includes('@media(prefers-reduced-motion:reduce){.composer-actions .dial-popover{animation:none}}'));
 const source=readFileSync(new URL('../components/JournalComposer.tsx',import.meta.url),'utf8');
 assert.ok(source.includes('background:moodSliderColor(value)'));assert.ok(source.includes("'--mood-gradient':moodSliderGradient"));
});
