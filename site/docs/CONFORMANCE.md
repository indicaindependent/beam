# Conformance: the seven interop checks

Status as of Dec 25 2026. "Proven" rows link to evidence anyone can re-run.

| # | Check | Status | Proof |
|---|---|---|---|
| 1 | Official `check_site` | **Proven** | `node conformance/check_site.mjs https://beam.warheatmap.app/` = `Result: PASS` (Dec 25 2026, including `P1 page.runs`). Same PASS on `https://mesh.warheatmap.app/`. |
| 2 | Default router + bring-your-own-key | **Default proven, BYOK pending** | Default: the manifest's `llm_router.base_url` is Beam's no-key demo desk (`/router/v1`, `mock: true`), a scripted OpenAI-compatible router that runs the real agent network and real site actions with no AI model and no key. It refuses any request carrying an `Authorization` header (`deploy/router.js`, tested). BYOK: `byok_router` is hosted Otari; a visitor's key goes from their browser straight to their provider. BYOK wiring proven against OpenRouter (the key reached the provider and got real provider replies); a full answered turn is still to do (test account has $0 model credit). |
| 3 | Internal agent + grounded read | **Proven** | "Draft a radio line for the newest Haiti event" with no key: `beam_desk` -> `briefer` -> `website_list_events` (live verified events) -> `squeezer` -> `website_draft_bulletin` -> guard PASS, 120/140 bytes (browser run, Dec 25 2026). |
| 4 | Partner network from a second origin, after consent | **Proven** | `mesh_bulletin` lives at `https://mesh.warheatmap.app/mesh_bulletin` and is the only origin in `allowed_peers`. `check_partner.mjs https://mesh.warheatmap.app/mesh_bulletin --origin https://beam.warheatmap.app` = OK. The runtime shows a consent card before the first call. Beam re-checks every partner line with its own guard (`guardPeer`). |
| 5 | A visitor's key never reaches a partner | **Proven** | `conformance/byok_capture.mjs` drives real headless Chrome and checks every request's URL, headers and body for the key. Dec 25 2026, OpenRouter and free Google AI Studio keys: the key went only to the provider in every session; 0 of 96 requests to `beam.warheatmap.app` and 0 of 3 to the partner `mesh.warheatmap.app` (during a real `mesh_bulletin` turn with the visitor's Allow click) carried it. |
| 6 | Private context (`sly_data`) | **Pending** | Beam holds no private values today. A test that shows a private value reaching the visitor without any model seeing it is still to add. |
| 7 | Fixture networks + guards panel | **Proven** | `conformance/fixtures/`: invalid network, call loop, over budget, denied origin. `tests/fixtures.test.mjs` runs each through the unmodified runtime (`validateNetwork`, `RemoteRegistry.checkCycle`, `consumeRemoteBudget`/`consumeAgentBudget`, `manifestAllowsPeer`); each is refused, with a passing control beside it. Live: **Show me the guards** at https://beam.warheatmap.app/#guards. |

Tests: `node --test tests/*.test.mjs` (site, 81) and `node --test deploy/tests/*.test.mjs` (data route + demo desk, 14).


## Model hand-off (Dec 25 2026)
A visitor who brings a key for a different provider never has to pick a model. `runtime/llm.js` swaps known spellings (Otari `alibaba/` to OpenRouter `qwen/`), and if the provider says a model is unknown, retired or overloaded it reads that provider's model list once, picks the same model or a small fast text model (newest first, never image/speech/preview), remembers it for the page and retries (at most 3 hops). Live proof: a free Google AI Studio key with no settings changed got a real answer from `models/gemini-3.5-flash-lite` after Google returned 404 for the network model and 503 for its busiest model. Tests: `deploy/tests/model_handoff.test.mjs` (5/5).
