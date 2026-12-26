'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ratingLabels } from '../lib/model';
import { Gauge, useAnimatedRating, blend } from './JournalComposer';

export default function SheetRatingSelect({
  rating,
  onRating,
  colors,
  disabled = false,
}: {
  rating: number;
  onRating: (rating: number) => void;
  colors: string[];
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ right: number; bottom: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const value = useAnimatedRating(rating);
  const color = blend(colors, value);

  useEffect(() => {
    if (!open) return;
    const dismiss = () => setOpen(false);
    function outside(e: PointerEvent) {
      const target = e.target as Node;
      if (root.current && !root.current.contains(target) && !menu.current?.contains(target)) {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [open]);

  function close(focus: boolean) {
    setOpen(false);
    if (focus) trigger.current?.focus({ preventScroll: true });
  }

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    setAnchor({
      right: Math.max(8, window.innerWidth - rect.right),
      bottom: window.innerHeight - rect.top + 8,
    });
    setOpen(true);
  }

  function choose(next: number) {
    onRating(next);
    close(true);
  }

  function trapTab(e: React.KeyboardEvent) {
    if (e.key !== 'Tab' || !menu.current || !trigger.current) return;
    const items = [
      trigger.current,
      ...menu.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
    ];
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      ref={root}
      className="sheet-rating"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          close(true);
        }
      }}
    >
      <span className="sheet-rating-label" aria-hidden="true">
        体調
      </span>
      <button
        type="button"
        ref={trigger}
        className="dial-button"
        disabled={disabled}
        aria-label={`体調を選択：${ratingLabels[rating - 1]}`}
        aria-expanded={open}
        aria-controls="sheet-rating-menu"
        onClick={toggle}
      >
        <Gauge value={value} color={color} />
      </button>
      {open &&
        anchor &&
        createPortal(
          <div
            ref={menu}
            id="sheet-rating-menu"
            data-sheet-rating-menu
            className="sheet-rating-menu"
            role="group"
            aria-label="体調の選択"
            style={{ right: anchor.right, bottom: anchor.bottom }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                close(true);
              } else {
                trapTab(e);
              }
            }}
          >
            {ratingLabels.map((label, i) => (
              <button
                type="button"
                key={label}
                aria-pressed={rating === i + 1}
                disabled={disabled}
                onClick={() => choose(i + 1)}
              >
                <span
                  className="sheet-rating-dot"
                  style={{ background: colors[i] }}
                  aria-hidden="true"
                />
                {label}
                {rating === i + 1 && (
                  <span className="sheet-rating-check" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
