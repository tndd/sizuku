# Tag groups and quantities

Ported from the original Shizuku `lib/tags.ts`, `lib/tag-statistics.ts`, and journal tag-picker/recorded-tag components.

- Preserve group order, with 未分類 pinned last. Seven group colors and twelve Lucide icons. Archived definitions disappear from the picker but observations remain.
- Every selected tag can carry a positive finite decimal quantity up to 1,000,000. Missing means 1; 1 is omitted visually, never deleted from stored observations.
- Recorded labels retain the original asymmetric 6/12/12/6 radius and separated quantity. Picker choices use pill outlines.
- Frequency/order and calendar badges count tagged posts. Quantity totals are a separate selectable series, requiring a specific tag so differing units are not combined.
- `sizuku-v1` remains readable: optional `catalog` and optional record `quantities` extend the contract without rewriting past records. Catalog changes use revision CAS, and renames atomically update saved tags and quantity keys. UI drafts update with successful rename.
- Import rejects conflicting same-ID records/catalog definitions rather than guessing. Existing 1,000-tag limit remains. Full original Sites backups are still unsupported; summaries/trash/sync metadata are never silently discarded.
- No network health-data transfer or auth changes. Preview fixtures are synthetic and include quantities; production does not seed data.
