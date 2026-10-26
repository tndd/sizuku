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
