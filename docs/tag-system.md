# Tag groups and quantities

Ported from the original Shizuku `lib/tags.ts`, `lib/tag-statistics.ts`, and journal tag-picker/recorded-tag components.

- Preserve group order, with 未分類 pinned last. Seven group colors and twelve Lucide icons. Archived definitions disappear from the picker but observations remain.
- Every selected tag can carry a positive finite decimal quantity up to 1,000,000. Missing means 1; 1 is omitted visually, never deleted from stored observations.
- Recorded labels retain the original asymmetric 6/12/12/6 radius and separated quantity. Picker choices use pill outlines.
- Frequency/order and calendar badges count tagged posts. Quantity totals are a separate selectable series, requiring a specific tag so differing units are not combined.
- `sizuku-v1` remains readable: optional `catalog` and optional record `quantities` extend the contract without rewriting past records. Catalog changes use revision CAS, and renames atomically update saved tags and quantity keys. UI drafts update with successful rename.
- Import rejects conflicting same-ID records/catalog definitions rather than guessing. Existing 1,000-tag limit remains. 旧Sites版の本番JSONは原本も保持して取り込みます。総括・ごみ箱は設定画面で参照し、同期履歴などの元の項目も再書出しできます。
- No network health-data transfer or auth changes. Preview fixtures are synthetic and include quantities; production does not seed data.

## Suggested tag selection

The composer keeps the existing literal matching and ranking. Selecting a suggestion adds that existing tag and consumes only its matching raw input span:

- A final partial query takes priority over an earlier complete mention: `朝にコーヒーを飲んだ。 コー` becomes `朝にコーヒーを飲んだ。 ` when コーヒー is selected.
- Otherwise only the last matching mention is removed. Other occurrences, surrounding whitespace, punctuation and newlines are preserved; there is no global replacement or whole-draft clearing.
- Width/case matching is normalized, but deletion uses original UTF-16/grapheme boundaries. If a match occupies only part of a compatibility glyph, the tag is added without deleting that ambiguous glyph.
- Mouse, touch, Enter and Space on a suggestion use the same operation. Focus returns to the composer and its selection/cursor is translated across the removed span. Enter in the textarea keeps its existing send behavior.
- IME composition hides suggestions. Stale draft snapshots, duplicate selections, archived/removed tags and the existing 20-tag limit cannot consume text. Other selected tag quantities and rating controls are unchanged.

Each composer suggestion also has provisional − / quantity / ＋ controls. They start at 1 and follow the existing picker's ±1 step, decrement floor of 1, and maximum of 1,000,000; the tag's configured unit is shown. Adjusting a candidate does not select it, remove text, or submit a record. Selecting the adjacent tag commits that quantity together with the raw-query consumption. Editing the input, confirming a tag, or sending discards provisional counts. Existing chosen tags and their fractional quantities are left intact. The ordinary tag picker remains available for decimal entry.
