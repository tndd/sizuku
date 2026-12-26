'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import {
  consumeTagSuggestion,
  stepSuggestionQuantity,
  tagSuggestions,
  type TagSuggestion,
} from '../lib/tag-suggestions';
import type { Catalog } from '../lib/tags';
import { quantityOf } from './TagControls';

/**
 * Shared inline tag-suggestion controller used by both JournalComposer and TagPickerSheet.
 * Handles IME composition safety, pointer-down capture so selection stays intact,
 * provisional quantity stepping, and caret restoration after consuming a matched token.
 */
export function useTagSuggestions({
  active,
  disabled,
  note,
  catalog,
  chosen,
  quantities,
  textareaRef,
  onNote,
  onChosen,
  onQuantities,
}: {
  active: boolean;
  disabled: boolean;
  note: string;
  catalog: Catalog;
  chosen: string[];
  quantities: Record<string, number>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onNote: (note: string) => void;
  onChosen: (chosen: string[]) => void;
  onQuantities: (q: Record<string, number>) => void;
}) {
  const [composing, setComposing] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const composingNow = useRef(false);
  const pointerSuggestion = useRef<{
    suggestion: TagSuggestion;
    quantity: number;
    change: -1 | 0 | 1;
  } | null>(null);
  const [draft, setDraft] = useState<{ source: string; quantities: Record<string, number> }>({
    source: '',
    quantities: {},
  });
  const pendingSelection = useRef<{
    note: string;
    start: number;
    end: number;
    direction: 'forward' | 'backward' | 'none';
  } | null>(null);

  const suggestions =
    active && !composing && !dismissed && !disabled ? tagSuggestions(note, catalog, chosen) : [];

  useLayoutEffect(() => {
    const selection = pendingSelection.current;
    pendingSelection.current = null;
    if (selection && selection.note === note && textareaRef.current) {
      textareaRef.current.focus({ preventScroll: true });
      textareaRef.current.setSelectionRange(selection.start, selection.end, selection.direction);
    }
  }, [note, textareaRef]);

  function candidateQuantity(name: string): number {
    return quantityOf(draft.source === note ? draft.quantities : undefined, name);
  }

  function chooseSuggestion(suggestion: TagSuggestion, quantity: number) {
    const textarea = textareaRef.current;
    if (
      disabled ||
      composingNow.current ||
      !textarea ||
      textarea.value !== note ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > 1000000
    ) {
      return;
    }
    const next = consumeTagSuggestion(
      note,
      catalog,
      chosen,
      suggestion,
      textarea.selectionStart,
      textarea.selectionEnd,
    );
    if (!next) return;
    pendingSelection.current = {
      note: next.note,
      start: next.selectionStart,
      end: next.selectionEnd,
      direction: textarea.selectionDirection,
    };
    const nextQuantities = { ...quantities };
    if (quantity === 1) delete nextQuantities[suggestion.name];
    else nextQuantities[suggestion.name] = quantity;
    setDraft({ source: next.note, quantities: {} });
    onChosen(next.chosen);
    onQuantities(nextQuantities);
    onNote(next.note);
    if (next.note === note) {
      pendingSelection.current = null;
      textarea.focus({ preventScroll: true });
    }
  }

  function remember(
    e: React.PointerEvent<HTMLButtonElement>,
    suggestion: TagSuggestion,
    quantity: number,
    change: -1 | 0 | 1,
  ) {
    e.preventDefault();
    pointerSuggestion.current = { suggestion, quantity, change };
  }

  function cancelPointer() {
    pointerSuggestion.current = null;
  }

  function activate(
    suggestion: TagSuggestion,
    quantity: number,
    change: -1 | 0 | 1,
    detail: number,
  ) {
    const pointer = pointerSuggestion.current;
    const action =
      detail > 0 && pointer?.suggestion.name === suggestion.name && pointer.change === change
        ? pointer
        : { suggestion, quantity, change };
    pointerSuggestion.current = null;
    if (action.change === 0) {
      chooseSuggestion(action.suggestion, action.quantity);
      return;
    }
    if (
      disabled ||
      composingNow.current ||
      textareaRef.current?.value !== note ||
      !consumeTagSuggestion(note, catalog, chosen, action.suggestion)
    ) {
      return;
    }
    setDraft((previous) => {
      const q = previous.source === note ? previous.quantities : {};
      return {
        source: note,
        quantities: {
          ...q,
          [action.suggestion.name]: stepSuggestionQuantity(
            quantityOf(q, action.suggestion.name),
            action.change as -1 | 1,
          ),
        },
      };
    });
  }

  function handleCompositionStart() {
    composingNow.current = true;
    pointerSuggestion.current = null;
    setComposing(true);
  }

  function handleCompositionEnd() {
    composingNow.current = false;
    setComposing(false);
  }

  function handleNoteChange(nextNote: string) {
    setDraft({ source: nextNote, quantities: {} });
    onNote(nextNote);
    setDismissed(false);
  }

  function resetDraft() {
    setDraft({ source: '', quantities: {} });
  }

  function resetComposing() {
    composingNow.current = false;
    setComposing(false);
  }

  function dismiss() {
    setDismissed(true);
    textareaRef.current?.focus({ preventScroll: true });
  }

  return {
    suggestions,
    composingNow,
    candidateQuantity,
    remember,
    cancelPointer,
    activate,
    dismiss,
    resetDraft,
    resetComposing,
    handleCompositionStart,
    handleCompositionEnd,
    handleNoteChange,
  };
}
