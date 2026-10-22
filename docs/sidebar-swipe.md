# Sidebar swipe from existing content

The mobile right-swipe gesture can start on ordinary record content, date buttons,
tag buttons, links, summaries and other non-editing buttons. It uses the existing
64px horizontal threshold, 24px vertical limit and 700ms time limit. The physical
24px screen edge remains reserved for browser/system navigation.

Touch listeners observe the capture phase so a descendant stopping propagation
does not hide the gesture. Start and move remain passive. Only a completed sidebar
swipe cancels touchend's default action, preventing activation of the starting
button/link. Taps, short movement, vertical scrolling, leftward gestures, long
presses and canceled/multitouch gestures are not consumed.

Text inputs, editable content, native labels/selects, sliders, horizontal scrolling
containers, selected text, dialogs and explicit data-no-sidebar-swipe regions
remain excluded. Opening an editor or modal continues to block sidebar gestures.

## Verification

- 2026-10-22: fixed base main 7e301e571b687938f8f970e5f97fa22a46449522.
- 190 unit tests passed, including 12 new tests executing the actual hook against
  a controlled DOM-event fixture; typecheck and production build passed.
- Browser regression cases include saved record prose/date/tag targets, ordinary
  button taps and descendant stopPropagation, plus existing scroll/edit/modal
  exclusions. Synthetic touch dispatch tests application routing, not Android/iOS
  native gesture arbitration. Actual browser verification is recorded in the PR.

Do not treat pure event tests or build success as physical-device acceptance.
