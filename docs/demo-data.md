# Rolling synthetic journal

The demo contains 730 calendar days, generated from fixed seed 20261018. It is synthetic: it contains no imported health records. The UI anchors it to the device's local date, uses local timestamps (including DST), updates after midnight/focus/visibility changes, and keeps today's entries at midnight so they never lie in the future. Relative observations are unchanged when the anchor moves. Real stored timestamps and the real journal's existing Asia/Tokyo grouping are not rewritten.

Production starts with the real local archive; demo requires an explicit click. Preview enters demo after client mount. Demo is never written to IndexedDB, exported as the real archive, or sent through sync. `/api/sync` remains unchanged. The list initially renders 100 records and can reveal every earlier record; all recorded dates remain available in the sidebar and calendar.

## Reproducible reference

`demoArchive('2026-10-18')` produces the fixed Asia/Tokyo fixture. `demoArchive(anchor, true)` uses the device's local wall clock for the same relative scenarios; tests run multiple TZ/DST/year-boundary cases. The UI uses the latter. Data values and record count are identical across anchors/time zones, while UTC timestamps vary correctly with local offset.

- Window: 2024-10-19 through 2026-10-18, inclusive
- 2,037 records; 662 recorded dates; 68 entirely missing dates
- 2,037 effective ratings: 81 at level 1, 299 at 2, 1,052 at 3, 497 at 4, 108 at 5
- 479 legacy `ratingExplicit=false` fixtures count as normal 3 in UI and analytics; the legacy flag remains solely for archival compatibility
- 91 days contain only legacy-default 3 records, including 63 with no comments
- Medication: 64 records, quantity 77; sleep: 662 records, 4,345 hours; walk: 136 records, 164 km
- Rare tags: travel 2; clinic 3 confined to a short window; stretch 4 introduced in the latest 21 days

## Intended situations and acceptance

| Generated situation | Intended check | Interpretation limit |
| --- | --- | --- |
| Five levels, 1–5 posts per day | Count-weighted distributions agree with independent counts | Not an average of daily percentages |
| Empty days and legacy-default days | Only a day with no posts is empty; saved legacy defaults count as neutral 3 | Existing archive flags are retained without treating a post as unrated |
| Local low-state default-value scenario | Historical default events are interpreted as neutral scores | Synthetic default 3 is not evidence of medical recovery or intervention benefit |
| Low morning state, noon medication, later variable state | Preserve temporal order and avoid interpreting medication as the cause of prior low state | No medication efficacy ground truth is claimed |
| Independent music assignment | No treatment term is inserted by the generator | Finite-sample association need not equal exactly zero |
| Rare/recent/local-window tags | Insufficient comparable observations remain unevaluable | More total data does not fix a local lack of support |
| Fractional quantities | Tag occurrence counts and quantity sums remain distinct | Quantities never become statistical outcome scores |

This realistic journal is a coverage fixture, not a clinical model or a simulation with known causal coefficients. Statistical-method validation uses separate positive/negative/null/confounding simulation fixtures and held-out seeds. Scenario intent is test/document metadata, never an input that tells the estimator its answer.
