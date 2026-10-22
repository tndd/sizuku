# Journal viewport behavior

The journal reserves the composer's measured visual footprint, including selected tags,
input expansion, safe-area padding and an overlay keyboard inset. Short journals fill
available height from the bottom. There is one 12px separation before the composer;
the old fixed 160px allowance and journal main bottom padding are no longer combined.

On composer/viewport movement, preserve `scrollY + composer.top`. Keyboard opening
therefore moves the visible records upward with the composer; closing reverses that
movement. User scrolling while open changes the anchor and is retained. Limits are
clamped to the document. New records follow only when already within 32px of the end.
Explicit journal/day/demo navigation starts at the bottom; search-result targeting
continues to position its requested record afterward.

Overlay inset uses `innerHeight - visualViewport.height - offsetTop` only for the
focused composer, scale approximately 1 and inset greater than 120px. A browser that
resizes innerHeight already has a smaller layout viewport, so it gets no second inset.
No global touch prevention is added. Composer movement no longer has an extra 520ms
transform animation that would lag the native keyboard; its input expansion keeps
its existing animation. The hook is mounted only on the journal screen.

Validation: pure geometry cases and synthetic VisualViewport browser tests are provided.
Native Android/iOS keyboard, browser toolbar collapse, pinch zoom and orientation
behavior still require real-device acceptance. A synthetic viewport is not evidence
of native keyboard correctness.

## Tag picker transition

Opening the tag picker captures the usable viewport and journal reading anchor before
moving real focus into the modal. The composer's background becomes inert; no hidden
input or outside-modal focus is used to keep an operating-system keyboard open.
During the modal, the existing scroll hook holds its reading anchor without unmounting.
For resize-content keyboards, padding and minimum height grow together to avoid both
native scroll clamping and consumption of the short journal's flexible spacer.

The sheet initially uses the captured visible area, then makes one bounded settle
transition to the live viewport. Rotation discards the stale dimensions; quantity-input
focus switches immediately to live positioning. Reduced motion removes the transition.
Tab stays inside the sheet, IME Escape is ignored, and every normal close path returns
focus to the plus button without forcing the text keyboard to reopen.

Closing an older-history view preserves its record anchor. A previously bottom-pinned
view resumes the normal end gap; this is not a claim that every background pixel stays
fixed on close. The composer itself may collapse normally when focus leaves it.
Physical Android/iOS keyboard behavior remains a separate acceptance requirement.
