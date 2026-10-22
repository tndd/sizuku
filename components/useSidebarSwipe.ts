'use client';
import {useEffect} from 'react';
import {createSidebarSwipe,sidebarSwipeMedia} from '../lib/sidebar-swipe';

const reservedGesture = 'input,textarea,select,label,[contenteditable]:not([contenteditable="false"]),[role="slider"],[role="dialog"],dialog,[data-no-sidebar-swipe]';

function inHorizontalScroller(target: Element) {
  for (let node: Element | null = target; node && node !== document.documentElement; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth && /^(auto|scroll)$/.test(getComputedStyle(node).overflowX)) return true;
  }
  return false;
}

/** Observe descendants in capture phase; only a completed sidebar swipe cancels activation. */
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
      if (event.touches.length !== 1 || !available() || !(target instanceof Element) || target.closest(reservedGesture) || inHorizontalScroller(target)) return;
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
      if (shouldOpen) {
        // A button/link can be the start target. Consume only the completed swipe,
        // not taps or scrolls, so its synthetic click cannot activate underneath.
        if (event.cancelable) event.preventDefault();
        open();
      }
    };
    document.addEventListener('touchstart',start,{passive:true,capture:true});
    document.addEventListener('touchmove',move,{passive:true,capture:true});
    document.addEventListener('touchend',end,{passive:false,capture:true});
    document.addEventListener('touchcancel',cancel,{passive:true,capture:true});
    window.addEventListener('blur',cancel);
    media.addEventListener('change',cancel);
    return () => {
      document.removeEventListener('touchstart',start,true);
      document.removeEventListener('touchmove',move,true);
      document.removeEventListener('touchend',end,true);
      document.removeEventListener('touchcancel',cancel,true);
      window.removeEventListener('blur',cancel);
      media.removeEventListener('change',cancel);
    };
  },[blocked,open]);
}
