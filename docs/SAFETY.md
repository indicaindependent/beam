# Safety

Draft for Max Headroom's grade. Plan: WarHeatMap Beam v3.0 final, section 5.

## What Beam will send
- Only events from warheatmap.app that are **verified** and at least **3 hours old**.
- No advice of our own: only attributed quotes from official sources, with the source named.
- Every send is shown byte for byte and needs the user's click. Nothing is sent automatically.

## What Beam never sends
- TODO (Max): the banned-content list (for example live positions, targeting details, names of private people).

## People who receive
- Receivers only listen. Listening never transmits, so it reveals nothing about them.
- TODO: receiver guidance (in GUIDE-RECEIVE.md).

## Limits and budgets
- Airtime budget per gateway. TODO: numbers after M3 hardware tests.

## Guard
- `js/bbf1.js` `guard()` refuses a line for plain-language reasons shown to the user. Tests: `tests/bbf1.test.mjs`.
