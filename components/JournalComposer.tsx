'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Plus, ArrowUp } from 'lucide-react';
import { keyboardInset } from '../lib/journal-scroll';
import { ratingAtPointer } from '../lib/mood-pointer';
import type { Catalog } from '../lib/tags';
import { ratingLabels } from '../lib/model';
import { moodSliderGradient, moodSliderColor } from '../lib/mood-slider';
import { TagMark, quantityOf } from './TagControls';
import { useTagSuggestions } from './useTagSuggestions';

export function useAnimatedRating(target: number) {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      current.current = target;
      setValue(target);
      return;
    }
    const from = current.current;
    let frame = 0;
    let start: number | undefined;
    function tick(now: number) {
      start ??= now;
      const t = Math.min(1, (now - start) / 320);
      current.current = from + (target - from) * (1 - (1 - t) ** 3);
      setValue(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

export function blend(colors: string[], value: number) {
  const low = Math.floor(value) - 1;
  const high = Math.min(4, low + 1);
  const f = value - Math.floor(value);
  return (
    '#' +
    colors[low]
      .slice(1)
      .match(/../g)!
      .map((v, i) =>
        Math.round(
          parseInt(v, 16) * (1 - f) + parseInt(colors[high].slice(i * 2 + 1, i * 2 + 3), 16) * f,
        )
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

export function Gauge({ value, color }: { value: number; color: string }) {
  const arc = ((value - 1) / 4) * 270;
  const angle = 135 + arc;
  return (
    <svg
      className="mood-gauge"
      viewBox="0 0 40 40"
      aria-hidden="true"
      data-value={value}
      data-angle={angle}
    >
      <circle
        cx="20"
        cy="20"
        r="16"
        fill="none"
        stroke="currentColor"
        strokeOpacity=".2"
        strokeWidth="3.5"
        pathLength="360"
        strokeDasharray="270 360"
        transform="rotate(135 20 20)"
      />
      <circle
        className="gauge-fill"
        cx="20"
        cy="20"
        r="16"
        fill="none"
        stroke={color}
        strokeWidth="3.5"
        strokeLinecap="round"
        pathLength="360"
        strokeDasharray={`${arc} 360`}
        transform="rotate(135 20 20)"
      />
      <g
        className="gauge-needle"
        transform={`rotate(${angle + 90} 20 20)`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
      >
        <path d="M20 15.8V9.5" strokeLinecap="round" />
        <circle cx="20" cy="20" r="3.6" />
      </g>
    </svg>
  );
}

type Props = {
  note: string;
  onNote: (note: string) => void;
  chosen: string[];
  onChosen: (chosen: string[]) => void;
  quantities: Record<string, number>;
  onQuantities: (q: Record<string, number>) => void;
  catalog: Catalog;
  rating: number;
  onRating: (rating: number) => void;
  colors: string[];
  bubbleColors: string[];
  onSend: () => void;
  onPicker: (trigger: HTMLButtonElement) => void;
  disabled: boolean;
  canSend: boolean;
  demo: boolean;
  status: string;
};

export default function JournalComposer({
  note,
  onNote,
  chosen,
  onChosen,
  quantities,
  onQuantities,
  catalog,
  rating,
  onRating,
  colors,
  bubbleColors,
  onSend,
  onPicker,
  disabled,
  canSend,
  demo,
  status,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [dial, setDial] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);

  const sugg = useTagSuggestions({
    active: editing,
    disabled,
    note,
    catalog,
    chosen,
    quantities,
    textareaRef: input,
    onNote,
    onChosen,
    onQuantities,
  });

  const pointerRating = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (!dial) pointerRating.current = null;
  }, [dial]);

  function keepInputFocus(e: React.PointerEvent<HTMLElement>) {
    if (document.activeElement === input.current) e.preventDefault();
  }

  function moveRating(e: React.PointerEvent<HTMLInputElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    onRating(ratingAtPointer(e.clientX, rect.left + 12, rect.width - 24));
  }

  function startRating(e: React.PointerEvent<HTMLInputElement>) {
    if (disabled || e.button !== 0 || !e.isPrimary || document.activeElement !== input.current) {
      return;
    }
    e.preventDefault();
    pointerRating.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    moveRating(e);
  }

  function closeDial() {
    setDial(false);
    if (document.activeElement !== input.current) {
      trigger.current?.focus({ preventScroll: true });
    }
  }

  const value = useAnimatedRating(rating);
  const color = blend(colors, value);

  function submit() {
    if (!canSend) return;
    sugg.resetDraft();
    setDial(false);
    onSend();
    input.current?.blur();
    setEditing(false);
  }

  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      const offset = viewport
        ? keyboardInset(
            window.innerHeight,
            viewport.height,
            viewport.offsetTop,
            viewport.scale,
            document.activeElement === input.current,
          )
        : 0;
      setKeyboardOffset(offset);
      wrap.current?.style.setProperty('--keyboard-offset', `${offset}px`);
      window.dispatchEvent(new Event('sizuku:composer-position'));
    };
    let frame = 0;
    let until = 0;
    function settle() {
      update();
      if (performance.now() < until) frame = requestAnimationFrame(settle);
    }
    function follow() {
      cancelAnimationFrame(frame);
      until = performance.now() + 700;
      settle();
    }
    update();
    viewport?.addEventListener('resize', follow);
    viewport?.addEventListener('scroll', follow);
    window.addEventListener('resize', follow);

    let pointerOrigin: { composer: boolean; dial: boolean } | undefined;
    function rememberPointer(e: PointerEvent) {
      const path = e.composedPath();
      pointerOrigin = {
        composer: !!wrap.current && path.includes(wrap.current),
        dial:
          (!!popover.current && path.includes(popover.current)) ||
          (!!trigger.current && path.includes(trigger.current)),
      };
    }
    function cancelPointer() {
      pointerOrigin = undefined;
    }
    function outside(e: MouseEvent) {
      const path = e.composedPath();
      const origin = e.detail > 0 ? pointerOrigin : undefined;
      pointerOrigin = undefined;
      const inComposer = origin?.composer ?? (!!wrap.current && path.includes(wrap.current));
      const inDial =
        origin?.dial ??
        ((!!popover.current && path.includes(popover.current)) ||
          (!!trigger.current && path.includes(trigger.current)));
      if (!inDial) setDial(false);
      if (!inComposer) {
        input.current?.blur();
        setEditing(false);
      }
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape' || sugg.composingNow.current || e.isComposing || e.keyCode === 229) {
        return;
      }
      if (dial) {
        setDial(false);
        if (document.activeElement !== input.current) {
          trigger.current?.focus({ preventScroll: true });
        }
        return;
      }
      input.current?.blur();
      setEditing(false);
    }

    document.addEventListener('pointerdown', rememberPointer, true);
    document.addEventListener('pointercancel', cancelPointer, true);
    document.addEventListener('click', outside);
    const textarea = input.current;
    textarea?.addEventListener('focus', follow);
    textarea?.addEventListener('blur', follow);
    window.addEventListener('keydown', escape);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', follow);
      viewport?.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
      document.removeEventListener('pointerdown', rememberPointer, true);
      document.removeEventListener('pointercancel', cancelPointer, true);
      document.removeEventListener('click', outside);
      textarea?.removeEventListener('focus', follow);
      textarea?.removeEventListener('blur', follow);
      window.removeEventListener('keydown', escape);
    };
  }, [dial, sugg.composingNow]);

  return (
    <div
      ref={wrap}
      className={`composer-wrap ${editing ? 'is-editing' : ''}`}
      style={
        {
          '--keyboard-offset': `${keyboardOffset}px`,
          '--rating': color,
          '--send-fill': bubbleColors[rating - 1],
          '--mood-1': colors[0],
          '--mood-2': colors[1],
          '--mood-3': colors[2],
          '--mood-4': colors[3],
          '--mood-5': colors[4],
        } as React.CSSProperties
      }
    >
      {chosen.length > 0 && (
        <div className="chosen-tags">
          {chosen.map((t) => (
            <button
              type="button"
              disabled={disabled}
              key={t}
              aria-label={`${t}を外す`}
              onClick={() => {
                onChosen(chosen.filter((x) => x !== t));
                const q = { ...quantities };
                delete q[t];
                onQuantities(q);
              }}
            >
              <TagMark catalog={catalog} name={t} quantity={quantityOf(quantities, t)} />
            </button>
          ))}
        </div>
      )}

      {sugg.suggestions.length > 0 && (
        <div
          className="composer-suggestions"
          role="group"
          aria-label="入力に一致するタグ"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              sugg.dismiss();
            }
          }}
        >
          <span className="suggestion-caption">一致するタグ</span>
          {sugg.suggestions.map((tag) => {
            const quantity = sugg.candidateQuantity(tag.name);
            return (
              <div className="suggestion-option" key={tag.name}>
                <button
                  type="button"
                  aria-label={`${tag.name}を追加`}
                  onPointerDown={(e) => sugg.remember(e, tag, quantity, 0)}
                  onPointerCancel={sugg.cancelPointer}
                  onClick={(e) => sugg.activate(tag, quantity, 0, e.detail)}
                >
                  <TagMark catalog={catalog} name={tag.name} />
                </button>
                <button
                  type="button"
                  aria-label={`${tag.name}の候補数量を1減らす`}
                  disabled={quantity <= 1}
                  onPointerDown={(e) => sugg.remember(e, tag, quantity, -1)}
                  onPointerCancel={sugg.cancelPointer}
                  onClick={(e) => sugg.activate(tag, quantity, -1, e.detail)}
                >
                  −
                </button>
                <output aria-label={`${tag.name}の候補数量`} aria-live="polite">
                  {quantity}
                </output>
                <button
                  type="button"
                  aria-label={`${tag.name}の候補数量を1増やす`}
                  disabled={quantity >= 1000000}
                  onPointerDown={(e) => sugg.remember(e, tag, quantity, 1)}
                  onPointerCancel={sugg.cancelPointer}
                  onClick={(e) => sugg.activate(tag, quantity, 1, e.detail)}
                >
                  ＋
                </button>
              </div>
            );
          })}
          <button
            type="button"
            className="suggestion-dismiss"
            aria-label="タグ候補を閉じる"
            onClick={sugg.dismiss}
          >
            ×
          </button>
        </div>
      )}

      <div className="composer">
        <textarea
          ref={input}
          rows={1}
          maxLength={4000}
          placeholder="ひとことを記録"
          aria-label="記録するひとこと"
          disabled={disabled}
          value={note}
          onFocus={() => setEditing(true)}
          onBlur={(e) => {
            if (!wrap.current?.contains(e.relatedTarget)) setEditing(false);
          }}
          onCompositionStart={sugg.handleCompositionStart}
          onCompositionEnd={sugg.handleCompositionEnd}
          onChange={(e) => sugg.handleNoteChange(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === 'Escape' &&
              !dial &&
              !sugg.composingNow.current &&
              !e.nativeEvent.isComposing &&
              e.nativeEvent.keyCode !== 229 &&
              sugg.suggestions.length
            ) {
              e.preventDefault();
              e.stopPropagation();
              sugg.dismiss();
              return;
            }
            if (
              e.key === 'Enter' &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              e.nativeEvent.keyCode !== 229
            ) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className="composer-actions">
          <button
            type="button"
            className="icon plus"
            disabled={disabled}
            aria-label="タグを選択"
            onPointerDown={keepInputFocus}
            onClick={(e) => {
              onPicker(e.currentTarget);
              setEditing(false);
              setDial(false);
            }}
          >
            <Plus size={18} strokeWidth={2} aria-hidden="true" />
          </button>
          <div className="right-actions">
            <div className="dial-container">
              <button
                type="button"
                ref={trigger}
                className="dial-button"
                disabled={disabled}
                aria-label={`体調を選択：${ratingLabels[rating - 1]}`}
                aria-expanded={dial}
                aria-controls="mood-picker"
                onPointerDown={keepInputFocus}
                onClick={() => setDial(!dial)}
              >
                <Gauge value={value} color={color} />
              </button>
              {dial && (
                <div
                  ref={popover}
                  id="mood-picker"
                  className="dial-popover"
                  style={{ '--mood-gradient': moodSliderGradient } as React.CSSProperties}
                  role="group"
                  aria-label="体調の選択"
                >
                  <div className="mood-heading">
                    <strong aria-live="polite">{ratingLabels[rating - 1]}</strong>
                    <button
                      type="button"
                      className="mood-close"
                      aria-label="体調の選択を閉じる"
                      onPointerDown={keepInputFocus}
                      onClick={closeDial}
                    >
                      ×
                    </button>
                  </div>
                  <div className="mood-track">
                    <div className="mood-track-visual">
                      <span
                        className="mood-thumb"
                        style={{
                          left: `${((value - 1) / 4) * 100}%`,
                          background: moodSliderColor(value),
                        }}
                      />
                    </div>
                    <input
                      className="mood-range"
                      disabled={disabled}
                      aria-label="体調"
                      aria-valuetext={ratingLabels[rating - 1]}
                      type="range"
                      min="1"
                      max="5"
                      step="1"
                      value={rating}
                      onChange={(e) => onRating(Number(e.target.value))}
                      onPointerDown={startRating}
                      onPointerMove={(e) => {
                        if (pointerRating.current === e.pointerId) moveRating(e);
                      }}
                      onPointerUp={(e) => {
                        if (pointerRating.current === e.pointerId) {
                          moveRating(e);
                          pointerRating.current = null;
                        } else {
                          onRating(Number(e.currentTarget.value));
                        }
                      }}
                      onPointerCancel={(e) => {
                        if (pointerRating.current === e.pointerId) pointerRating.current = null;
                      }}
                      onLostPointerCapture={(e) => {
                        if (pointerRating.current === e.pointerId) pointerRating.current = null;
                      }}
                      onKeyUp={(e) => {
                        if (
                          [
                            'ArrowLeft',
                            'ArrowRight',
                            'ArrowUp',
                            'ArrowDown',
                            'Home',
                            'End',
                            'PageUp',
                            'PageDown',
                            'Enter',
                          ].includes(e.key)
                        ) {
                          onRating(Number(e.currentTarget.value));
                        }
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              className="send"
              aria-label="記録を送信"
              disabled={!canSend}
              onClick={(e) => {
                e.stopPropagation();
                submit();
              }}
            >
              <ArrowUp size={18} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <p className="composer-note">
        {demo
          ? 'デモ閲覧中'
          : status
            ? `この端末に保存 · ${status}`
            : chosen.length && !note.trim()
              ? 'タグだけで記録できます'
              : 'この端末に保存 · Shift＋Enterで改行'}
      </p>
    </div>
  );
}
