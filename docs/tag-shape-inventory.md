# Tag shape inventory (2026-10-21)

This bounded source inventory covers all tag badge renderers in components/*.tsx.

- JournalComposer: chosen chips and matching candidates already rounded; unchanged.
- TagControls.TagBrowser: picker, editor, search tag lists. Outer choices already rounded; inner TagMark now consistently rounded. Selection outline/disabled state/colors remain unchanged.
- TagControls.TagPicker: selected quantity-cart badges now rounded. Quantity semantics unchanged.
- TagControls.TagManager: tag edit choices now rounded internally; group headings/add/edit buttons are not tag badges and unchanged.
- JournalSearch: selected filter and candidate badges/wrappers now rounded. Search-result badges were plain, not underlined: now pill-outlined in their existing foreground color with their transparent background retained.
- JournalEntry: recorded underline tags unchanged.
- TagCharts / Statistics: tag names in chart headings, summary rows, native select options and prose are semantic text, not styled tag badges; unchanged.
- Journal tag-detail heading / native calendar filter options: text, unchanged.
- ImportedHistory: no interactive tag badge renderer.

Outside the rating control, only corner geometry and search candidate/result pill outline/padding change. Existing theme/group colors, backgrounds, selection outlines, quantities, labels and callbacks are retained. Editor slider uses the existing 1–5 score, labels and current theme palette, and displays implicit historical scores as normal3 consistently with recordRating. No persistence schema change.

Verification: unit and SSR checks executed; browser test sources added but not executed locally. Actual mobile touch/layout and theme rendering remain browser QA work.
