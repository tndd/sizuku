import { todayKey, shiftDay, calendarDates, type Overview } from './journal.ts';
import { lightBubbleColors, darkBubbleColors } from './appearance.ts';

export type CalendarMode = 'automatic' | 'manual' | 'average';
export type CalendarSample = { id: string; date: string; recordedAt: string; score: number | null };
export type CalendarScore = {
  date: string;
  score: number | null;
  rounded: number | null;
  baselineOnly: boolean;
  observedCount: number;
  unscoredCount: number;
  elapsedHours: number;
};

export const CALENDAR_MODES: { id: CalendarMode; label: string }[] = [
  { id: 'automatic', label: '自動計算' },
  { id: 'manual', label: '手動の総括' },
  { id: 'average', label: '記録の平均' },
];
export const HALF_LIFE_HOURS = [1, 3, 6, 12, 24];
export const DEFAULT_HALF_LIFE_HOURS = 6;
export const BAD_RECORD_WEIGHTS = [1, 1.5, 2, 3, 4];
export const COLOR_SENSITIVITIES = [0.5, 1, 2];
export const COMPARISON_PERIODS: {
  id: 'month' | '30days' | '90days';
  label: string;
  days: number | null;
}[] = [
  { id: 'month', label: '当月', days: null },
  { id: '30days', label: '直近30日', days: 30 },
  { id: '90days', label: '直近90日', days: 90 },
];

export type CalendarPreferences = {
  mode: CalendarMode;
  halfLifeHours: number;
  badRecordWeight: number;
  colorMode: 'absolute' | 'relative';
  comparisonPeriod: 'month' | '30days' | '90days';
  colorSensitivity: number;
};

export function calendarPreferences(value: unknown): CalendarPreferences {
  const v = value as Partial<CalendarPreferences> | null;
  return {
    mode: CALENDAR_MODES.some((m) => m.id === v?.mode) ? (v!.mode as CalendarMode) : 'automatic',
    halfLifeHours:
      typeof v?.halfLifeHours === 'number' && HALF_LIFE_HOURS.includes(v.halfLifeHours)
        ? v.halfLifeHours
        : DEFAULT_HALF_LIFE_HOURS,
    badRecordWeight:
      typeof v?.badRecordWeight === 'number' && BAD_RECORD_WEIGHTS.includes(v.badRecordWeight)
        ? v.badRecordWeight
        : 1,
    colorMode: v?.colorMode === 'absolute' ? 'absolute' : 'relative',
    comparisonPeriod: COMPARISON_PERIODS.some((p) => p.id === v?.comparisonPeriod)
      ? (v!.comparisonPeriod as CalendarPreferences['comparisonPeriod'])
      : '90days',
    colorSensitivity:
      typeof v?.colorSensitivity === 'number' && COLOR_SENSITIVITIES.includes(v.colorSensitivity)
        ? v.colorSensitivity
        : 1,
  };
}

const recordWeight = (score: number, weight: number) => (score <= 2 ? weight : 1);

function validateWeight(weight: number) {
  if (!Number.isFinite(weight) || weight < 1 || weight > 4) {
    throw Error('Invalid bad-record weight');
  }
}

export const roundedCalendarScore = (score: number | null) =>
  score === null ? null : Math.max(1, Math.min(5, Math.round(score)));

const HOUR = 3600000;

// Integral of 3 + (score - 3) exp(-ln(2) t / halfLife). expm1 is stable for tiny intervals.
export function integratedScore(score: number, hours: number, halfLifeHours = DEFAULT_HALF_LIFE_HOURS) {
  if (!(halfLifeHours > 0) || !Number.isFinite(halfLifeHours)) throw Error('Invalid half-life');
  const k = Math.LN2 / halfLifeHours;
  return 3 * hours + ((score - 3) * -Math.expm1(-k * hours)) / k;
}

export function automaticDayScore(
  date: string,
  samples: CalendarSample[],
  now = new Date(),
  halfLifeHours = DEFAULT_HALF_LIFE_HOURS,
  badRecordWeight = 1,
  local = false,
): CalendarScore {
  validateWeight(badRecordWeight);
  const start = Date.parse(date + (local ? 'T00:00:00' : 'T00:00:00+09:00'));
  const next = local ? Date.parse(shiftDay(date, 1) + 'T00:00:00') : start + 24 * HOUR;
  const end = Math.min(next, now.getTime());
  const elapsedHours = Math.max(0, (end - start) / HOUR);
  const empty: CalendarScore = {
    date,
    score: null,
    rounded: null,
    baselineOnly: false,
    observedCount: 0,
    unscoredCount: 0,
    elapsedHours,
  };
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > now.getTime()) return empty;

  const rows = samples
    .filter((s) => {
      const at = Date.parse(s.recordedAt);
      return at >= start && at < next && at <= end;
    })
    .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt) || a.id.localeCompare(b.id));

  const scored = rows.filter(
    (s) => s.score !== null && Number.isFinite(s.score) && s.score >= 1 && s.score <= 5,
  );
  const unscoredCount = rows.length - scored.length;

  let integral = 0;
  let weightedHours = 0;
  let cursor = start;
  let state = 3;

  const addInterval = (hours: number) => {
    const weight = recordWeight(state, badRecordWeight);
    integral += weight * integratedScore(state, hours, halfLifeHours);
    weightedHours += weight * hours;
  };

  for (const sample of scored) {
    const at = Date.parse(sample.recordedAt);
    addInterval((at - cursor) / HOUR);
    cursor = at;
    state = sample.score!;
  }
  addInterval((end - cursor) / HOUR);

  const score = elapsedHours > 0 ? Math.max(1, Math.min(5, integral / weightedHours)) : 3;
  return {
    date,
    score,
    rounded: roundedCalendarScore(score),
    baselineOnly: scored.length === 0,
    observedCount: scored.length,
    unscoredCount,
    elapsedHours,
  };
}

export function calendarScores(
  overview: Overview,
  dates: string[],
  mode: CalendarMode,
  now = new Date(),
  halfLifeHours = DEFAULT_HALF_LIFE_HOURS,
  badRecordWeight = 1,
): CalendarScore[] {
  validateWeight(badRecordWeight);
  const days = new Map(overview.days.map((d) => [d.date, d]));
  const summaries = new Map(overview.summaries.map((d) => [d.date, d]));
  const samples = new Map<string, CalendarSample[]>();
  const visibleDates = new Set(dates);
  for (const sample of overview.calendarSamples ?? []) {
    const timestamp = Date.parse(sample.recordedAt);
    if (!Number.isFinite(timestamp) || timestamp > now.getTime()) continue;
    const date = new Date(timestamp + 9 * HOUR).toISOString().slice(0, 10);
    if (!visibleDates.has(date)) continue;
    const rows = samples.get(date) ?? [];
    rows.push(sample);
    samples.set(date, rows);
  }
  return dates.map((date) => {
    if (mode === 'automatic' && overview.calendarSamples !== undefined) {
      return automaticDayScore(date, samples.get(date) ?? [], now, halfLifeHours, badRecordWeight);
    }
    const rows = samples.get(date) ?? [];
    const weightedMean = () => {
      if (overview.calendarSamples === undefined || !rows.length) return null;
      const valid = rows.filter(
        (s) => s.score === null || (Number.isFinite(s.score) && s.score >= 1 && s.score <= 5),
      );
      const denominator = valid.reduce(
        (total, s) => total + recordWeight(s.score ?? 3, badRecordWeight),
        0,
      );
      return denominator
        ? valid.reduce(
            (total, s) => total + (s.score ?? 3) * recordWeight(s.score ?? 3, badRecordWeight),
            0,
          ) / denominator
        : null;
    };
    const value =
      date > todayKey(now)
        ? null
        : mode === 'manual'
          ? (summaries.get(date)?.score ?? null)
          : mode === 'average'
            ? badRecordWeight === 1
              ? (days.get(date)?.score ?? null)
              : weightedMean()
            : null;
    return {
      date,
      score: value,
      rounded: roundedCalendarScore(value),
      baselineOnly: false,
      observedCount: rows.filter((s) => s.score !== null).length,
      unscoredCount: rows.filter((s) => s.score === null).length,
      elapsedHours: 0,
    };
  });
}

/** Fixed reference window: shown month, or N days ending at its last day (today for current month). */
export function comparisonDates(
  month: string,
  period: CalendarPreferences['comparisonPeriod'],
  now = new Date(),
): string[] {
  const days = calendarDates(month).filter((date) => date.startsWith(month) && date <= todayKey(now));
  if (period === 'month' || !days.length) return days;
  const length = COMPARISON_PERIODS.find((p) => p.id === period)?.days ?? 30;
  return Array.from({ length }, (_, i) => shiftDay(days[days.length - 1], i - (length - 1)));
}

export type RelativeScale = {
  percentiles: Record<string, number>;
  count: number;
  status: 'ready' | 'insufficient' | 'equal';
};

export function relativeEligible(score: CalendarScore, mode: CalendarMode) {
  return (
    score.score !== null &&
    Number.isFinite(score.score) &&
    !score.baselineOnly &&
    (mode === 'manual' || score.observedCount > 0) &&
    !(mode === 'automatic' && score.elapsedHours === 0)
  );
}

export function relativeScale(scores: CalendarScore[], mode: CalendarMode): RelativeScale {
  const eligible = scores.filter((s) => relativeEligible(s, mode));
  if (eligible.length < 2) return { percentiles: {}, count: eligible.length, status: 'insufficient' };
  const values = eligible.map((s) => s.score!).sort((a, b) => a - b);
  if (values[values.length - 1] - values[0] <= 1e-10) {
    return { percentiles: {}, count: values.length, status: 'equal' };
  }
  const percentiles: Record<string, number> = {};
  for (const score of eligible) {
    let below = 0;
    let tied = 0;
    for (const value of values) {
      if (value < score.score! - 1e-10) below++;
      else if (Math.abs(value - score.score!) <= 1e-10) tied++;
    }
    percentiles[score.date] = (below + tied / 2) / values.length;
  }
  return { percentiles, count: values.length, status: 'ready' };
}

export function relativePercentile(
  score: CalendarScore,
  mode: CalendarMode,
  scale: RelativeScale,
): number | null {
  if (!relativeEligible(score, mode) || scale.status !== 'ready') return null;
  return scale.percentiles[score.date] ?? null;
}

function parseHex(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function interpolatePalette(palette: readonly string[], t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (palette.length - 1);
  const low = Math.floor(scaled);
  const high = Math.min(palette.length - 1, low + 1);
  const f = scaled - low;
  const a = parseHex(palette[low]);
  const b = parseHex(palette[high]);
  const r = Math.round(a[0] + (b[0] - a[0]) * f);
  const g = Math.round(a[1] + (b[1] - a[1]) * f);
  const bl = Math.round(a[2] + (b[2] - a[2]) * f);
  return `rgb(${r}, ${g}, ${bl})`;
}

/**
 * Harmonized relative day color mapped onto the app's unified 5-level rating palette.
 * Lower percentiles map toward red, median toward neutral gray, higher toward green/blue.
 * Equal values always share an exact percentile and color in both light and dark themes.
 */
export function relativeColor(
  score: CalendarScore,
  mode: CalendarMode,
  scale: RelativeScale,
  sensitivity = 1,
  dark = false,
): string | null {
  const percentile = relativePercentile(score, mode, scale);
  if (percentile === null) return null;
  if (!Number.isFinite(sensitivity) || sensitivity <= 0) return null;
  const signed = (percentile - 0.5) * 2; // [-1, 1]
  const curved = Math.sign(signed) * Math.pow(Math.abs(signed), 1 / sensitivity);
  const t = (curved + 1) / 2;
  return interpolatePalette(dark ? darkBubbleColors : lightBubbleColors, t);
}
