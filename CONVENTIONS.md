# Conventions for Blueprints

The same ideas as the app's [CONVENTIONS](https://github.com/averages-io/averages.io/blob/main/CONVENTIONS.md), and what's
different here.

## Scripts

- Plain JavaScript for current browsers. No framework, no packages, nothing loaded from another site.
- The files in `src/js` share one scope, in the order of `SCRIPTS` in `scripts/build.mjs`: a file can use what the ones
  before it made. Nothing is put on `window` except `BP` (from `first.js`).
- `npm run lint` is report-only. It can't see that the files share a scope, so don't let it turn a `let` into a `const`.
- Formatted with Prettier: `npx prettier --write src test scripts --print-width 200 --single-quote --arrow-parens avoid`.
- Anything a teacher or student typed goes through `esc()` before it becomes HTML. No exceptions: titles of
  assignments come from outside.
- No inline event handlers and no inline scripts. The safety headers block them.
- Every change to a score goes through `change()`, so it can be undone, saved and drawn.

## Look

- Paper `#ecece6`, ink `#121212`, 1px lines, and **one** accent, `#0041ba`. Red is only for points or a grade lost.
- Archivo, 125% wide and 800 for headings and numbers.
- Cells share their lines. No cards, shadows, gradients or rounded boxes on the page itself.
- Text is never smaller than 13px and always has AA contrast.
- Things move only when it helps, and not at all when the device asks for less motion.

## Words

- Short and plain. No em dashes. Say what it does, not how.

## Comments

- What the code does and why, in plain words. No people's names. Test data uses made-up people.
