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
export type CalendarPreferences = {
    mode: CalendarMode; halfLifeHours: number; badRecordWeight: number;
    colorMode: 'absolute' | 'relative'; comparisonPeriod: 'month' | '30days'; colorSensitivity: number;
};
export function calendarPreferences(value: unknown): CalendarPreferences {
    const v = value as Partial<CalendarPreferences> | null;
    return {
        mode: CALENDAR_MODES.some(m => m.id === v?.mode) ? v!.mode as CalendarMode : 'automatic',
        halfLifeHours: typeof v?.halfLifeHours === 'number' && HALF_LIFE_HOURS.includes(v.halfLifeHours) ? v.halfLifeHours : DEFAULT_HALF_LIFE_HOURS,
        badRecordWeight: typeof v?.badRecordWeight === 'number' && BAD_RECORD_WEIGHTS.includes(v.badRecordWeight) ? v.badRecordWeight : 1,
        colorMode: v?.colorMode === 'relative' ? 'relative' : 'absolute',
        comparisonPeriod: v?.comparisonPeriod === '30days' ? '30days' : 'month',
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

/** Fixed reference window: shown month, or 30 days ending at its last day (today for the current month). */
export function comparisonDates(month: string, period: CalendarPreferences['comparisonPeriod'], now = new Date()): string[] {
    const days = calendarDates(month).filter(date => date.startsWith(month) && date <= todayKey(now));
    if (period === 'month' || !days.length) return days;
    return Array.from({ length: 30 }, (_, i) => shiftDay(days[days.length - 1], i - 29));
}
export type RelativeScale = { min: number | null; max: number | null; count: number; status: 'ready' | 'insufficient' | 'equal' };
export function relativeEligible(score: CalendarScore, mode: CalendarMode) {
    return score.score !== null && Number.isFinite(score.score) && !score.baselineOnly && (mode === 'manual' || score.observedCount > 0) && !(mode === 'automatic' && score.elapsedHours === 0);
}
export function relativeScale(scores: CalendarScore[], mode: CalendarMode): RelativeScale {
    const values = scores.filter(s => relativeEligible(s, mode)).map(s => s.score!);
    if (values.length < 2) return { min: values[0] ?? null, max: values[0] ?? null, count: values.length, status: 'insufficient' };
    const min = Math.min(...values), max = Math.max(...values);
    return { min, max, count: values.length, status: max - min <= 1e-10 ? 'equal' : 'ready' };
}
/** Lower scores are worse. Equal values always share a color, without rank tie-breaking. */
export function relativeColor(score: CalendarScore, mode: CalendarMode, scale: RelativeScale, sensitivity = 1): string | null {
    if (!relativeEligible(score, mode) || scale.status !== 'ready' || scale.min === null || scale.max === null) return null;
    if (!Number.isFinite(sensitivity) || sensitivity <= 0) return null;
    const t = Math.pow(Math.max(0, Math.min(1, (scale.max - score.score!) / (scale.max - scale.min))), 1 / sensitivity);
    return `rgb(255, ${Math.round(255 - 163 * t)}, ${Math.round(255 - 163 * t)})`;
}
