export type Theme = 'system' | 'light' | 'dark';

export const themes: readonly { value: Theme; label: string }[] = [
  { value: 'system', label: '端末に合わせる' },
  { value: 'light', label: 'ライト' },
  { value: 'dark', label: 'ダーク' },
];

/**
 * Unified 5-level rating color system (1: 最悪 〜 5: 最高).
 * Shared across timeline dots, rating bars, composer slider, rating menus,
 * statistics charts, and calendar indicators.
 */
export const lightRatingColors = ['#E55365', '#E8B84B', '#B5BEB9', '#38B884', '#3D92E6'];
export const darkRatingColors = ['#F07585', '#DFBA5E', '#97A39D', '#5CC49A', '#62ABF0'];

/**
 * Softened surface fills derived from the unified palette for record bubbles
 * and calendar day tiles. Paired with dark ink (#222825) for legible contrast.
 */
export const lightBubbleColors = ['#FAD1D6', '#F9E8B8', '#E3E8E5', '#C7F0DC', '#CBE4FC'];
export const darkBubbleColors = ['#E8A0AA', '#E2C982', '#B9C3BD', '#8AD0B1', '#8EC0EC'];
