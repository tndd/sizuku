export type Theme = 'system' | 'light' | 'dark';
export const themes: {value: Theme; label: string}[] = [
 {value: 'system', label: '端末に合わせる'},
 {value: 'light', label: 'ライト'},
 {value: 'dark', label: 'ダーク'},
];
// モックで確定した色。バーと吹き出しは独立した用途別の配色。
export const lightRatingColors = ['#FFA0AA', '#FFE069', '#E1E1E1', '#86FFB5', '#87C5FF'];
export const darkRatingColors = ['#DA7A85', '#D0B03F', '#A1A1A1', '#59B488', '#5FA7D6'];
export const lightBubbleColors = ['#FFCBD0', '#FFEEAC', '#EEEEEE', '#BCFFD6', '#BDDFFF'];
// 基準のブラック配色＋白25%。バーを濃くしても連動させない。
export const darkBubbleColors = ['#EEA1AA', '#E6CC72', '#C0C0C0', '#87CFAC', '#8CC5EB'];
