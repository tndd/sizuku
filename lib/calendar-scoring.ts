import { todayKey, shiftDay, calendarDates, type Overview } from './journal.ts';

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
export const COMPARISON_PERIODS: { id: 'month' | '30days' | '90days'; label: string; days: number | null }[] = [
    { id: 'month', label: '当月', days: null },
    { id: '30days', label: '直近30日', days: 30 },
    { id: '90days', label: '直近90日', days: 90 },
];
export type CalendarPreferences = {
    mode: CalendarMode; halfLifeHours: number; badRecordWeight: number;
    colorMode: 'absolute' | 'relative'; comparisonPeriod: 'month' | '30days' | '90days'; colorSensitivity: number;
};
export function calendarPreferences(value: unknown): CalendarPreferences {
    const v = value as Partial<CalendarPreferences> | null;
    return {
        mode: CALENDAR_MODES.some(m => m.id === v?.mode) ? v!.mode as CalendarMode : 'automatic',
        halfLifeHours: typeof v?.halfLifeHours === 'number' && HALF_LIFE_HOURS.includes(v.halfLifeHours) ? v.halfLifeHours : DEFAULT_HALF_LIFE_HOURS,
        badRecordWeight: typeof v?.badRecordWeight === 'number' && BAD_RECORD_WEIGHTS.includes(v.badRecordWeight) ? v.badRecordWeight : 1,
        // Decided 2026-11-04 (Issue #155): relative coloring is the default so
        // the month reads by rank out of the box; absolute stays selectable in
        // the calendar screen's own settings.
        colorMode: v?.colorMode === 'absolute' ? 'absolute' : 'relative',
        // Decided 2026-11-04 (Issue #155): the comparison window defaults to
        // the trailing 90 days.
        comparisonPeriod: COMPARISON_PERIODS.some(p => p.id === v?.comparisonPeriod) ? v!.comparisonPeriod as CalendarPreferences['comparisonPeriod'] : '90days',
        colorSensitivity: typeof v?.colorSensitivity === 'number' && COLOR_SENSITIVITIES.includes(v.colorSensitivity) ? v.colorSensitivity : 1,
    };
}
const recordWeight = (score: number, weight: number) => score <= 2 ? weight : 1;
function validateWeight(weight: number) {
    if (!Number.isFinite(weight) || weight < 1 || weight > 4) throw Error('Invalid bad-record weight');
}
export const roundedCalendarScore = (score: number | null) => score === null ? null : Math.max(1, Math.min(5, Math.round(score)));
const HOUR = 3600000;
// Integral of 3 + (score - 3) exp(-ln(2) t / halfLife). expm1 is stable for tiny intervals.
export function integratedScore(score: number, hours: number, halfLifeHours = DEFAULT_HALF_LIFE_HOURS) {
    if (!(halfLifeHours > 0) || !Number.isFinite(halfLifeHours)) throw Error('Invalid half-life');
    const k = Math.LN2 / halfLifeHours;
    return 3 * hours + (score - 3) * -Math.expm1(-k * hours) / k;
}
export function automaticDayScore(date: string, samples: CalendarSample[], now = new Date(), halfLifeHours = DEFAULT_HALF_LIFE_HOURS, badRecordWeight = 1, local = false): CalendarScore {
    validateWeight(badRecordWeight);
    const start = Date.parse(date + (local ? 'T00:00:00' : 'T00:00:00+09:00'));
    const next = local ? Date.parse(shiftDay(date,1) + 'T00:00:00') : start + 24 * HOUR;
    const end = Math.min(next, now.getTime());
    const elapsedHours = Math.max(0, (end - start) / HOUR);
    const empty: CalendarScore = { date, score: null, rounded: null, baselineOnly: false, observedCount: 0, unscoredCount: 0, elapsedHours };
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > now.getTime()) return empty;
    // A timestamp is authoritative. Archived future/misdated rows cannot leak into this day.
    const rows = samples.filter(s => {
        const at = Date.parse(s.recordedAt);
        return at >= start && at < next && at <= end;
    }).sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt) || a.id.localeCompare(b.id));
    const scored = rows.filter(s => s.score !== null && Number.isFinite(s.score) && s.score >= 1 && s.score <= 5);
    const unscoredCount = rows.length - scored.length;
    let integral = 0, weightedHours = 0, cursor = start, state = 3;
    const addInterval = (hours: number) => {
        const weight = recordWeight(state, badRecordWeight);
        integral += weight * integratedScore(state, hours, halfLifeHours);
        weightedHours += weight * hours;
    };
    for (const sample of scored) {
        const at = Date.parse(sample.recordedAt);
        addInterval((at - cursor) / HOUR);
        cursor = at;
        state = sample.score!; // Replace, never add to the previous state.
    }
    addInterval((end - cursor) / HOUR);
    // Exactly at midnight there is no elapsed interval to average: show the new day's baseline.
    const score = elapsedHours > 0 ? Math.max(1, Math.min(5, integral / weightedHours)) : 3;
    return { date, score, rounded: roundedCalendarScore(score), baselineOnly: scored.length === 0, observedCount: scored.length, unscoredCount, elapsedHours };
}
export function calendarScores(overview: Overview, dates: string[], mode: CalendarMode, now = new Date(), halfLifeHours = DEFAULT_HALF_LIFE_HOURS, badRecordWeight = 1): CalendarScore[] {
    validateWeight(badRecordWeight);
    const days = new Map(overview.days.map(d => [d.date, d]));
    const summaries = new Map(overview.summaries.map(d => [d.date, d]));
    const samples = new Map<string, CalendarSample[]>();
    const visibleDates = new Set(dates);
    for (const sample of overview.calendarSamples ?? []) {
        const timestamp = Date.parse(sample.recordedAt);
        if (!Number.isFinite(timestamp) || timestamp > now.getTime()) continue;
        const date = new Date(timestamp + 9 * HOUR).toISOString().slice(0, 10);
        if (!visibleDates.has(date)) continue;
        const rows = samples.get(date) ?? [];
        rows.push(sample); samples.set(date, rows);
    }
    return dates.map(date => {
        if (mode === 'automatic' && overview.calendarSamples !== undefined) return automaticDayScore(date, samples.get(date) ?? [], now, halfLifeHours, badRecordWeight);
        const rows = samples.get(date) ?? [];
        const weightedMean = () => {
            if (overview.calendarSamples === undefined) return null;
            if (!rows.length) return null;
            const valid = rows.filter(s => s.score === null || (Number.isFinite(s.score) && s.score >= 1 && s.score <= 5));
            const denominator = valid.reduce((total, s) => total + recordWeight(s.score ?? 3, badRecordWeight), 0);
            return denominator ? valid.reduce((total, s) => total + (s.score ?? 3) * recordWeight(s.score ?? 3, badRecordWeight), 0) / denominator : null;
        };
        const value = date > todayKey(now) ? null : mode === 'manual' ? summaries.get(date)?.score ?? null : mode === 'average' ? (badRecordWeight === 1 ? days.get(date)?.score ?? null : weightedMean()) : null;
        return { date, score: value, rounded: roundedCalendarScore(value), baselineOnly: false, observedCount: (samples.get(date) ?? []).filter(s => s.score !== null).length, unscoredCount: (samples.get(date) ?? []).filter(s => s.score === null).length, elapsedHours: 0 };
    });
}

/** Fixed reference window: shown month, or N days ending at its last day (today for the current month). */
export function comparisonDates(month: string, period: CalendarPreferences['comparisonPeriod'], now = new Date()): string[] {
    const days = calendarDates(month).filter(date => date.startsWith(month) && date <= todayKey(now));
    if (period === 'month' || !days.length) return days;
    const length = COMPARISON_PERIODS.find(p => p.id === period)?.days ?? 30;
    return Array.from({ length }, (_, i) => shiftDay(days[days.length - 1], i - (length - 1)));
}
/**
 * Percentile scale over the eligible days of the comparison window.
 * Each day's percentile is its mid-rank: (days below + half the tied days)
 * / total, in (0, 1). Ranking instead of min-max normalization keeps one
 * extreme day from compressing every other day into the same color, and
 * tied scores always share one percentile, hence one color.
 */
export type RelativeScale = { percentiles: Record<string, number>; count: number; status: 'ready' | 'insufficient' | 'equal' };
export function relativeEligible(score: CalendarScore, mode: CalendarMode) {
    return score.score !== null && Number.isFinite(score.score) && !score.baselineOnly && (mode === 'manual' || score.observedCount > 0) && !(mode === 'automatic' && score.elapsedHours === 0);
}
export function relativeScale(scores: CalendarScore[], mode: CalendarMode): RelativeScale {
    const eligible = scores.filter(s => relativeEligible(s, mode));
    if (eligible.length < 2) return { percentiles: {}, count: eligible.length, status: 'insufficient' };
    const values = eligible.map(s => s.score!).sort((a, b) => a - b);
    if (values[values.length - 1] - values[0] <= 1e-10) return { percentiles: {}, count: values.length, status: 'equal' };
    const percentiles: Record<string, number> = {};
    for (const score of eligible) {
        let below = 0, tied = 0;
        for (const value of values) {
            if (value < score.score! - 1e-10) below++;
            else if (Math.abs(value - score.score!) <= 1e-10) tied++;
        }
        percentiles[score.date] = (below + tied / 2) / values.length;
    }
    return { percentiles, count: values.length, status: 'ready' };
}
/** The day's percentile (0-1) inside the comparison window, or null. */
export function relativePercentile(score: CalendarScore, mode: CalendarMode, scale: RelativeScale): number | null {
    if (!relativeEligible(score, mode) || scale.status !== 'ready') return null;
    return scale.percentiles[score.date] ?? null;
}
/** Lower scores are worse. Equal values always share a color, without rank tie-breaking. */
export function relativeColor(score: CalendarScore, mode: CalendarMode, scale: RelativeScale, sensitivity = 1): string | null {
    const percentile = relativePercentile(score, mode, scale);
    if (percentile === null) return null;
    if (!Number.isFinite(sensitivity) || sensitivity <= 0) return null;
    const t = Math.pow(1 - percentile, 1 / sensitivity);
    return `rgb(255, ${Math.round(255 - 163 * t)}, ${Math.round(255 - 163 * t)})`;
}
