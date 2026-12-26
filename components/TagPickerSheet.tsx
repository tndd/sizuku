'use client';
import { useEffect, useRef, useState } from 'react';
import type { Catalog } from '../lib/tags';
import { TagMark, TagPicker } from './TagControls';
import SheetRatingSelect from './SheetRatingSelect';
import PanelDatetime from './PanelDatetime';
import { useTagSuggestions } from './useTagSuggestions';
import type { useTagPickerModal } from './useTagPickerModal';

export default function TagPickerSheet({
  open,
  present,
  modal,
  catalog,
  usage,
  chosen,
  quantities,
  note,
  rating,
  pickerAt,
  colors,
  ready,
  busy,
  demo,
  onChosen,
  onQuantities,
  onNote,
  onRating,
  onPickerAt,
  onSaveCatalog,
  onClose,
  onSend,
}: {
  open: boolean;
  present: boolean;
  modal: ReturnType<typeof useTagPickerModal>;
  catalog: Catalog;
  usage: Record<string, number>;
  chosen: string[];
  quantities: Record<string, number>;
  note: string;
  rating: number;
  pickerAt: string | null;
  colors: string[];
  ready: boolean;
  busy: boolean;
  demo: boolean;
  onChosen: (chosen: string[]) => void;
  onQuantities: (q: Record<string, number>) => void;
  onNote: (note: string) => void;
  onRating: (rating: number) => void;
  onPickerAt: (at: string | null) => void;
  onSaveCatalog?: (c: Catalog) => Promise<void>;
  onClose: () => void;
  onSend: () => void;
}) {
  const noteInput = useRef<HTMLTextAreaElement>(null);
  const canSend = ready && !busy && !demo;
  const [sessionId, setSessionId] = useState(0);
  const wasOpen = useRef(false);

  const sugg = useTagSuggestions({
    active: open,
    disabled: busy || !ready,
    note,
    catalog,
    chosen,
    quantities,
    textareaRef: noteInput,
    onNote,
    onChosen,
    onQuantities,
  });

  useEffect(() => {
    if (open && !wasOpen.current) {
      setSessionId((n) => n + 1);
      sugg.resetComposing();
    }
    wasOpen.current = open;
  }, [open]);

  if (!open && !present) return null;

  return (
    <div
      ref={open ? modal.layer : undefined}
      className={`modal-layer tag-picker-layer ${open ? 'is-open' : 'is-closing'}`}
      inert={present && !open}
      aria-hidden={present && !open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={open ? modal.sheet : undefined}
        className={`sheet tag-picker-sheet ${modal.settling ? 'is-settling' : ''}`}
        style={open ? modal.style : undefined}
        role="dialog"
        aria-modal="true"
        aria-label="タグを選択"
        tabIndex={-1}
        onKeyDown={open ? modal.onKeyDown : undefined}
        onCompositionStart={open ? modal.onCompositionStart : undefined}
        onCompositionEnd={open ? modal.onCompositionEnd : undefined}
        onFocusCapture={open ? modal.onFocusCapture : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <TagPicker
          key={sessionId}
          catalog={catalog}
          usage={usage}
          chosen={chosen}
          quantities={quantities}
          onChosen={onChosen}
          onQuantities={onQuantities}
          disabled={busy}
          onSaveCatalog={onSaveCatalog}
          ratingControl={
            <SheetRatingSelect
              rating={rating}
              onRating={onRating}
              colors={colors}
              disabled={busy}
            />
          }
          headingAction={<PanelDatetime value={pickerAt} onChange={onPickerAt} disabled={busy} />}
        />

        <div className="tag-picker-note">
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

          <textarea
            ref={noteInput}
            aria-label="記録するひとこと"
            placeholder="ひとことを記録"
            rows={2}
            maxLength={4000}
            value={note}
            disabled={busy || !ready}
            onCompositionStart={sugg.handleCompositionStart}
            onCompositionEnd={sugg.handleCompositionEnd}
            onChange={(e) => sugg.handleNoteChange(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === 'Escape' &&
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
                e.nativeEvent.keyCode !== 229 &&
                canSend
              ) {
                e.preventDefault();
                onSend();
              }
            }}
          />
        </div>

        <div className="tag-picker-actions">
          <button type="button" className="pill tag-picker-close" onClick={onClose}>
            閉じる
          </button>
          <button
            type="button"
            className="pill tag-picker-send"
            disabled={!canSend}
            onClick={onSend}
          >
            送信
          </button>
        </div>
      </section>
    </div>
  );
}
