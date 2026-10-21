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
