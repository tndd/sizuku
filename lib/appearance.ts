export type Theme = 'system' | 'light' | 'dark';
export const themes: {value: Theme; label: string}[] = [
 {value: 'system', label: '端末に合わせる'},
 {value: 'light', label: 'ライト'},
 {value: 'dark', label: 'ダーク'},
];
// モックで確定した色。バーと吹き出しは独立した用途別の配色。
export const lightRatingColors = ['#F23E51', '#F2C30C', '#C0C0C0', '#0CF266', '#0E84F2'];
export const darkRatingColors = ['#DA7A85', '#D0B03F', '#A1A1A1', '#59B488', '#5FA7D6'];
// ライトの吹き出し・タイル地色は案Bの体調色55%＋白45%で連動させる。
export const lightBubbleColors = ['#F8959F', '#F8DE79', '#DCDCDC', '#79F8AB', '#7ABBF8'];
// 基準のブラック配色＋白25%。バーを濃くしても連動させない。
export const darkBubbleColors = ['#EEA1AA', '#E6CC72', '#C0C0C0', '#87CFAC', '#8CC5EB'];
// ドット型タグの地色の濃さ（倍率）。地色は両テーマとも同じ導き方で、
// 基本色をこの割合で白へ混ぜて作る（×1.0＝「原色」は混ぜず基本色
// そのまま）。既定は 0.6 倍。表示だけの設定で、記録データには入らない。
export const tagDotFillStorageKey = 'sizuku-tag-dot-fill';
export const defaultTagDotFill = 60;
export const tagDotFillOptions: {value: number; label: string}[] = [
 {value: 100, label: '原色'},
 {value: 80, label: '0.8倍'},
 {value: 60, label: '0.6倍'},
 {value: 40, label: '0.4倍'},
 {value: 25, label: '0.25倍'},
];
export function parseTagDotFill(raw: string | null | undefined): number {
 const value = Number(raw);
 return tagDotFillOptions.some(option => option.value === value) ? value : defaultTagDotFill;
}
// 大きさ設定（Issue #152、設定画面の「大きさ」セクション）。記録リストの
// 吹き出しとタグの大きさで、フォントと余白は互いに独立に調整できる。
// 端末ごとの表示の好みであり、記録データには入らない（同期対象外）。
// 左右の余白は左右同値の1つの値で持つ（Issue #161 で右のみ＋左＝右＋3px
// の形から変更）。#161 以前の保存値は bubblePadRight しか持たないため、
// 読み込みではその値を左右の値として引き継ぐ（parseSizeSettings 参照）。
export const sizeSettingsStorageKey = 'sizuku-sizes';
export type SizeSettings = {bubbleFont: number; bubblePadY: number; bubblePadX: number; chipPadY: number};
export const defaultSizeSettings: SizeSettings = {bubbleFont: 16, bubblePadY: 8, bubblePadX: 8, chipPadY: 3};
export const sizeRanges: Record<keyof SizeSettings, {min: number; max: number}> = {
 bubbleFont: {min: 13, max: 19},
 bubblePadY: {min: 0, max: 16},
 bubblePadX: {min: 0, max: 16},
 chipPadY: {min: 1, max: 5},
};
function clampSize(key: keyof SizeSettings, value: unknown): number {
 const range = sizeRanges[key];
 const n = typeof value === 'number' ? value : Number(value);
 if (!Number.isFinite(n)) return defaultSizeSettings[key];
 return Math.round(Math.min(range.max, Math.max(range.min, n)) * 100) / 100;
}
export function parseSizeSettings(raw: string | null | undefined): SizeSettings {
 if (!raw) return {...defaultSizeSettings};
 let parsed: unknown;
 try { parsed = JSON.parse(raw); } catch { return {...defaultSizeSettings}; }
 if (!parsed || typeof parsed !== 'object') return {...defaultSizeSettings};
 const record = parsed as Record<string, unknown>;
 return {
  bubbleFont: clampSize('bubbleFont', record.bubbleFont),
  bubblePadY: clampSize('bubblePadY', record.bubblePadY),
  // Migration (#161): a pre-#161 save has no bubblePadX, only the old
  // bubblePadRight. Carry that value over as the shared horizontal
  // padding (clamped to the new range) so the reader's tuning is not
  // silently reset to the default; other fields are unchanged in shape.
  bubblePadX: clampSize('bubblePadX', record.bubblePadX ?? record.bubblePadRight),
  chipPadY: clampSize('chipPadY', record.chipPadY),
 };
}
