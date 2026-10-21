/** Keep the physical screen edge free for system/browser navigation. */
export const sidebarSwipeMedia = '(max-width: 767px) and (pointer: coarse)';
export type SwipePoint = { x: number; y: number; at: number };
export function createSidebarSwipe() {
  let start: SwipePoint | null = null;
  return {
    cancel() { start = null; },
    start(point: SwipePoint, allowed: boolean) {
      start = allowed && point.x >= 24 && point.x <= 72 ? point : null;
    },
    move(point: SwipePoint) {
      if (!start) return;
      const dx = point.x - start.x, dy = Math.abs(point.y - start.y);
      // Once a scroll or a leftward gesture wins, it cannot later become a swipe.
      if (dx < -12 || dy > 24 || (dy > 12 && dy > Math.abs(dx)) || point.at - start.at > 700) start = null;
    },
    end(point: SwipePoint) {
      this.move(point);
      const origin = start;
      start = null;
      return !!origin && point.x - origin.x >= 64 && Math.abs(point.y - origin.y) <= 24;
    },
  };
}
