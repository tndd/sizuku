'use client';
import {useEffect} from 'react';
import {createSidebarSwipe,sidebarSwipeMedia} from '../lib/sidebar-swipe';

const interactive = 'input,textarea,select,button,a,summary,label,[contenteditable]:not([contenteditable="false"]),[role="slider"],[role="button"],[role="dialog"],dialog,[data-no-sidebar-swipe]';

function inHorizontalScroller(target: Element) {
  for (let node: Element | null = target; node && node !== document.documentElement; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth && /^(auto|scroll)$/.test(getComputedStyle(node).overflowX)) return true;
  }
  return false;
}

/** Passive listeners deliberately leave scrolling and browser gestures untouched. */
export function useSidebarSwipe(blocked: boolean, open: () => void) {
  useEffect(() => {
    if (blocked) return;
    const media = window.matchMedia(sidebarSwipeMedia), gesture = createSidebarSwipe();
    let identifier: number | null = null;
    const available = () => media.matches && !document.querySelector('[role="dialog"],dialog[open]') && !window.getSelection()?.toString();
    const point = (touch: Touch, event: TouchEvent) => ({x:touch.clientX,y:touch.clientY,at:event.timeStamp});
    const cancel = () => { identifier = null; gesture.cancel(); };
    const start = (event: TouchEvent) => {
      cancel();
      const target = event.target;
      if (event.touches.length !== 1 || !available() || !(target instanceof Element) || target.closest(interactive) || inHorizontalScroller(target)) return;
      identifier = event.touches[0].identifier;
      gesture.start(point(event.touches[0],event),true);
    };
    const move = (event: TouchEvent) => {
      if (event.touches.length !== 1 || !available()) { cancel(); return; }
      const touch = [...event.touches].find(t => t.identifier === identifier);
      if (touch) gesture.move(point(touch,event));
    };
    const end = (event: TouchEvent) => {
      const touch = [...event.changedTouches].find(t => t.identifier === identifier);
      const shouldOpen = touch && event.touches.length === 0 && available() && gesture.end(point(touch,event));
      cancel();
      if (shouldOpen) open();
    };
    document.addEventListener('touchstart',start,{passive:true});
    document.addEventListener('touchmove',move,{passive:true});
    document.addEventListener('touchend',end,{passive:true});
    document.addEventListener('touchcancel',cancel,{passive:true});
    window.addEventListener('blur',cancel);
    media.addEventListener('change',cancel);
    return () => {
      document.removeEventListener('touchstart',start);
      document.removeEventListener('touchmove',move);
      document.removeEventListener('touchend',end);
      document.removeEventListener('touchcancel',cancel);
      window.removeEventListener('blur',cancel);
      media.removeEventListener('change',cancel);
    };
  },[blocked,open]);
}
