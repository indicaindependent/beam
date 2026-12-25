# Beam Bulletin Format v1 (BBF1)

Status: **v0.2.1, PASS (Max 959fef38 + d622dfc0)**. Code and tests are the reference: `site/js/bbf1.js` (sha256 1f209a3f...), `site/tests/bbf1.test.mjs` (60 tests).

- Budget: 140 bytes of UTF-8 per line (`MAX_BYTES`), with a 110-byte short profile (`SHORT_BYTES`) if the real radio limit proves lower in M3.
- Layout: human words first, codes last. Receivers parse only the tail (`parseTail`).
- The event ID is a stable 4-character code (`shortId`) that anyone can check on warheatmap.app.
- Trimming removes whole words from the body only, never the region or the tail.
- Peer lines from mesh_bulletin (`packPeer`) start with `X1`, carry `V0`, no warheatmap ID and no Beam trust words.
- `guard()` checks a line before any send and gives plain-language reasons.

TODO: field-by-field tail grammar and test vectors (from the plan's section 4.3).
