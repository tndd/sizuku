import { shiftDay } from '../journal.ts';
import {
  bootstrapMeanInterval,
  hashString,
  mean,
  normalizeRecords,
  type NormalizedDataset,
  type NormalizedRecord,
  type StatRecord,
} from './records.ts';

export type ShortTermWindow = 'short' | 'sameDay' | 'nextDay';

export const SHORT_TERM_WINDOWS: readonly {
  id: ShortTermWindow;
  label: string;
  description: string;
}[] = [
  { id: 'short', label: '30分〜6時間後', description: '頓服など数時間以内の反応' },
  { id: 'sameDay', label: '当日そのあと', description: '記録した日の残りの時間' },
  { id: 'nextDay', label: '翌日', description: '翌日の平均体調への持ち越し' },
];

export interface ShortTermEpisode {
  id: string;
  day: string;
  at: string;
  startRating: number;
  followRating: number;
  delta: number;
  elapsedMinutes: number | null;
  baselineDelta: number | null;
  quantity: number;
}

export interface StartRatingStratum {
  startRating: number;
  tagCount: number;
  tagMeanDelta: number | null;
  baselineCount: number;
  baselineMeanDelta: number | null;
  netEffect: number | null;
}

export interface ShortTermTagAnalysis {
  tag: string;
  window: ShortTermWindow;
  totalTagEvents: number;
  pairedCount: number;
  matchedCount: number;
  baselineTotalCount: number;
  tagMeanDelta: number | null;
  baselineMeanDelta: number | null;
  /** Start-rating matched excess delta: tagMeanDelta - baselineMeanDelta */
  netEffect: number | null;
  /** 90% bootstrap interval around netEffect when matchedCount >= 4 */
  netInterval: [number, number] | null;
  improvedShare: number | null;
  worsenedShare: number | null;
  unchangedShare: number | null;
  byStartRating: StartRatingStratum[];
  episodes: ShortTermEpisode[];
  tier: 'enough' | 'reference' | 'few';
}

export interface ShortTermOverview {
  window: ShortTermWindow;
  tags: ShortTermTagAnalysis[];
}

const MIN_SHORT_MS = 30 * 60 * 1000;
const MAX_SHORT_MS = 6 * 60 * 60 * 1000;

interface RawPair {
  id: string;
  day: string;
  at: string;
  startRating: number;
  startStratum: number;
  followRating: number;
  delta: number;
  elapsedMinutes: number | null;
  tags: Set<string>;
  quantities: Record<string, number>;
}

function buildRecordPairs(
  records: readonly NormalizedRecord[],
  window: 'short' | 'sameDay',
): RawPair[] {
  const pairs: RawPair[] = [];
  const n = records.length;

  for (let i = 0; i < n; i++) {
    const rec = records[i];
    const followRatings: number[] = [];
    let firstFollowMs: number | null = null;

    for (let j = i + 1; j < n; j++) {
      const next = records[j];
      const elapsed = next.ms - rec.ms;
      if (window === 'short') {
        if (elapsed < MIN_SHORT_MS) continue;
        if (elapsed > MAX_SHORT_MS) break;
      } else {
        if (next.day !== rec.day) break;
        if (elapsed < MIN_SHORT_MS) continue;
      }
      followRatings.push(next.rating);
      if (firstFollowMs === null) firstFollowMs = next.ms;
    }

    if (!followRatings.length) continue;
    const followRating = mean(followRatings)!;
    pairs.push({
      id: rec.id,
      day: rec.day,
      at: rec.at,
      startRating: rec.rating,
      startStratum: rec.rating,
      followRating,
      delta: followRating - rec.rating,
      elapsedMinutes:
        firstFollowMs !== null ? Math.round((firstFollowMs - rec.ms) / 60000) : null,
      tags: new Set(rec.tags),
      quantities: rec.quantities,
    });
  }

  return pairs;
}

function buildNextDayPairs(dataset: NormalizedDataset): RawPair[] {
  const pairs: RawPair[] = [];
  for (const dayBucket of dataset.days) {
    const nextDay = dataset.byDay.get(shiftDay(dayBucket.day, 1));
    if (!nextDay) continue;
    const startRating = dayBucket.mean;
    const startStratum = Math.max(1, Math.min(5, Math.round(startRating)));
    const followRating = nextDay.mean;
    pairs.push({
      id: dayBucket.day,
      day: dayBucket.day,
      at: dayBucket.records[0].at,
      startRating,
      startStratum,
      followRating,
      delta: followRating - startRating,
      elapsedMinutes: null,
      tags: dayBucket.tags,
      quantities: dayBucket.tagQuantities,
    });
  }
  return pairs;
}

function analyzeTagPairs(
  tag: string,
  window: ShortTermWindow,
  pairs: readonly RawPair[],
  totalTagEvents: number,
): ShortTermTagAnalysis {
  const tagPairs = pairs.filter((p) => p.tags.has(tag));
  const basePairs = pairs.filter((p) => !p.tags.has(tag));

  const baseByStratum = new Map<number, number[]>();
  for (const p of basePairs) {
    const list = baseByStratum.get(p.startStratum);
    if (list) list.push(p.delta);
    else baseByStratum.set(p.startStratum, [p.delta]);
  }
  const baseMeanByStratum = new Map<number, number>();
  for (const [stratum, deltas] of baseByStratum) {
    baseMeanByStratum.set(stratum, mean(deltas)!);
  }

  const tagByStratum = new Map<number, number[]>();
  for (const p of tagPairs) {
    const list = tagByStratum.get(p.startStratum);
    if (list) list.push(p.delta);
    else tagByStratum.set(p.startStratum, [p.delta]);
  }

  // ATT-style matching: each tagged event is paired with the natural-recovery
  // mean delta for untagged events starting from the exact same rating level.
  const matchedTagDeltas: number[] = [];
  const matchedBaseDeltas: number[] = [];
  const excessDeltas: number[] = [];

  for (const p of tagPairs) {
    const baseMean = baseMeanByStratum.get(p.startStratum);
    if (baseMean === undefined) continue;
    matchedTagDeltas.push(p.delta);
    matchedBaseDeltas.push(baseMean);
    excessDeltas.push(p.delta - baseMean);
  }

  const tagMeanDelta = matchedTagDeltas.length
    ? mean(matchedTagDeltas)
    : mean(tagPairs.map((p) => p.delta));
  const baselineMeanDelta = matchedBaseDeltas.length ? mean(matchedBaseDeltas) : null;
  const netEffect = excessDeltas.length ? mean(excessDeltas) : null;
  const netInterval =
    excessDeltas.length >= 4
      ? bootstrapMeanInterval(excessDeltas, hashString(`${tag}:${window}`))
      : null;

  const improvedCount = tagPairs.filter((p) => p.delta >= 0.5).length;
  const worsenedCount = tagPairs.filter((p) => p.delta <= -0.5).length;
  const improvedShare = tagPairs.length ? improvedCount / tagPairs.length : null;
  const worsenedShare = tagPairs.length ? worsenedCount / tagPairs.length : null;
  const unchangedShare = tagPairs.length
    ? (tagPairs.length - improvedCount - worsenedCount) / tagPairs.length
    : null;

  const byStartRating: StartRatingStratum[] = [1, 2, 3, 4, 5].map((rating) => {
    const tDeltas = tagByStratum.get(rating) ?? [];
    const bDeltas = baseByStratum.get(rating) ?? [];
    const tMean = mean(tDeltas);
    const bMean = mean(bDeltas);
    return {
      startRating: rating,
      tagCount: tDeltas.length,
      tagMeanDelta: tMean,
      baselineCount: bDeltas.length,
      baselineMeanDelta: bMean,
      netEffect: tMean !== null && bMean !== null ? tMean - bMean : null,
    };
  });

  const episodes: ShortTermEpisode[] = [...tagPairs]
    .reverse()
    .slice(0, 20)
    .map((p) => ({
      id: p.id,
      day: p.day,
      at: p.at,
      startRating: p.startRating,
      followRating: p.followRating,
      delta: p.delta,
      elapsedMinutes: p.elapsedMinutes,
      baselineDelta: baseMeanByStratum.get(p.startStratum) ?? null,
      quantity: p.quantities[tag] ?? 1,
    }));

  const tier: ShortTermTagAnalysis['tier'] =
    matchedTagDeltas.length >= 8 ? 'enough' : matchedTagDeltas.length >= 3 ? 'reference' : 'few';

  return {
    tag,
    window,
    totalTagEvents,
    pairedCount: tagPairs.length,
    matchedCount: matchedTagDeltas.length,
    baselineTotalCount: basePairs.length,
    tagMeanDelta,
    baselineMeanDelta,
    netEffect,
    netInterval,
    improvedShare,
    worsenedShare,
    unchangedShare,
    byStartRating,
    episodes,
    tier,
  };
}

export function analyzeShortTermFromDataset(
  dataset: NormalizedDataset,
  tags: readonly string[],
  window: ShortTermWindow,
): ShortTermOverview {
  const pairs =
    window === 'nextDay'
      ? buildNextDayPairs(dataset)
      : buildRecordPairs(dataset.records, window);

  const allTags = [...new Set([...tags, ...dataset.records.flatMap((r) => r.tags)])];
  const results = allTags
    .map((tag) => {
      const totalEvents =
        window === 'nextDay'
          ? dataset.days.filter((d) => d.tags.has(tag)).length
          : dataset.records.filter((r) => r.tags.includes(tag)).length;
      return analyzeTagPairs(tag, window, pairs, totalEvents);
    })
    .filter((row) => row.totalTagEvents > 0)
    .sort((a, b) => {
      const tierRank = (t: ShortTermTagAnalysis['tier']) =>
        t === 'enough' ? 0 : t === 'reference' ? 1 : 2;
      return (
        tierRank(a.tier) - tierRank(b.tier) ||
        b.matchedCount - a.matchedCount ||
        b.totalTagEvents - a.totalTagEvents ||
        a.tag.localeCompare(b.tag, 'ja')
      );
    });

  return { window, tags: results };
}

export function analyzeShortTerm(
  records: readonly StatRecord[],
  tags: readonly string[],
  options: { timeZone: string; window?: ShortTermWindow },
): ShortTermOverview {
  const dataset = normalizeRecords(records, options.timeZone);
  return analyzeShortTermFromDataset(dataset, tags, options.window ?? 'short');
}
