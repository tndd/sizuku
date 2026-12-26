import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { normalizeRecords } from '../lib/statistics/records.ts';
import { analyzeOverviewFromDataset, OVERVIEW_PERIODS } from '../lib/statistics/overview.ts';
import { analyzeShortTermFromDataset, SHORT_TERM_WINDOWS } from '../lib/statistics/short-term.ts';
import { analyzeLongTermFromDataset, LONG_TERM_SPANS } from '../lib/statistics/long-term.ts';
import {
  formatTagChartValue,
  tagChartColorForTag,
  tagColorForTag,
  tagAccentTone,
  nearestTagAccentColor,
  NEUTRALIZED_ACCENT,
} from '../lib/tag-charts.ts';

const require = createRequire(import.meta.url);
const { catalogFor } = require('../lib/model.ts');
const { lightRatingColors } = require('../lib/appearance.ts');

function loadTsx(relPath, resolver) {
  const source = readFileSync(new URL(relPath, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', compiled)(resolver, mod, mod.exports);
  return mod.exports;
}

const tagControls = loadTsx('../components/TagControls.tsx', (name) =>
  name === '../lib/tags'
    ? require('../lib/tags.ts')
    : name === '../lib/tag-charts'
      ? { tagChartColorForTag, tagColorForTag, tagAccentTone, nearestTagAccentColor }
      : require(name),
);

const trendCharts = loadTsx('../components/statistics/TrendChart.tsx', (name) => require(name));

const overviewTab = loadTsx('../components/statistics/OverviewTab.tsx', (name) =>
  name === '../../lib/statistics/overview'
    ? { OVERVIEW_PERIODS }
    : name === '../../lib/tag-charts'
      ? { formatTagChartValue }
      : name === '../TagControls'
        ? tagControls
        : name === './TrendChart'
          ? trendCharts
          : require(name),
);

const shortTermTab = loadTsx('../components/statistics/ShortTermTab.tsx', (name) =>
  name === '../../lib/statistics/short-term'
    ? { SHORT_TERM_WINDOWS }
    : name === '../TagControls'
      ? tagControls
      : require(name),
);

const longTermTab = loadTsx('../components/statistics/LongTermTab.tsx', (name) =>
  name === '../../lib/statistics/long-term'
    ? { LONG_TERM_SPANS }
    : name === '../../lib/tag-charts'
      ? { NEUTRALIZED_ACCENT, tagColorForTag }
      : name === '../../lib/tags'
        ? require('../lib/tags.ts')
        : name === './TrendChart'
          ? trendCharts
          : require(name),
);

const Statistics = loadTsx('../components/Statistics.tsx', (name) =>
  name === '../lib/statistics/records'
    ? { normalizeRecords }
    : name === '../lib/statistics/overview'
      ? { analyzeOverviewFromDataset }
      : name === '../lib/statistics/short-term'
        ? { analyzeShortTermFromDataset }
        : name === '../lib/statistics/long-term'
          ? { analyzeLongTermFromDataset }
          : name === '../lib/model'
            ? { catalogFor }
            : name === '../lib/appearance'
              ? { lightRatingColors }
              : name === './statistics/OverviewTab'
                ? overviewTab
                : name === './statistics/ShortTermTab'
                  ? shortTermTab
                  : name === './statistics/LongTermTab'
                    ? longTermTab
                    : require(name),
).default;

const record = {
  id: '00000000-0000-4000-8000-000000000001',
  at: '2026-10-21T00:00:00Z',
  rating: 3,
  ratingExplicit: true,
  note: 'synthetic',
  tags: [],
};

const render = (records, tags) =>
  renderToStaticMarkup(
    React.createElement(Statistics, {
      archive: { format: 'sizuku-v1', records, tags },
      demo: false,
    }),
  );

test('empty archive renders explicit empty state', () => {
  const html = render([], []);
  assert.match(html, /まだ記録がありません/);
});

test('single untagged record renders overview metrics and 3-tab structure', () => {
  const html = render([record], []);
  assert.match(html, /role="tablist"/);
  assert.match(html, />推移・リズム</);
  assert.match(html, />短期の反応</);
  assert.match(html, />継続・比較</);
  assert.match(html, /1日（1件）/);
  assert.match(html, /この期間にタグ付きの記録はありません/);
});

test('conflicting duplicate IDs render an explicit alert instead of throwing or faking zero', () => {
  const html = render([record, { ...record, rating: 5 }], ['散歩']);
  assert.match(html, /role="alert"/);
  assert.match(html, /統計を計算できませんでした/);
});

test('overview tag list is ordered by record count descending with direct inspect actions', () => {
  const mk = (suffix, tags) => ({
    ...record,
    id: `00000000-0000-4000-8000-00000000000${suffix}`,
    tags,
  });
  const html = render(
    [mk(1, ['少数']), mk(2, ['多数']), mk(3, ['多数']), mk(4, ['多数'])],
    ['少数', '多数'],
  );
  assert.ok(
    html.indexOf('data-overview-tag="多数"') < html.indexOf('data-overview-tag="少数"'),
  );
  assert.match(html, />短期反応</);
  assert.match(html, />期間比較</);
});
