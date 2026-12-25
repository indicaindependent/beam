# Conformance: the seven interop checks

Status as of Dec 25 2026. "Proven" rows link to evidence anyone can re-run.

| # | Check | Status | Proof |
|---|---|---|---|
| 1 | Official `check_site` | **Proven** | `node conformance/check_site.mjs https://beam.warheatmap.app/` = `Result: PASS` (Dec 25 2026, including `P1 page.runs`). Same PASS on `https://mesh.warheatmap.app/`. |
| 2 | Default router + bring-your-own-key | **Default proven, BYOK pending** | Default: the manifest's `llm_router.base_url` is Beam's no-key demo desk (`/router/v1`, `mock: true`), a scripted OpenAI-compatible router that runs the real agent network and real site actions with no AI model and no key. It refuses any request carrying an `Authorization` header (`deploy/router.js`, tested). BYOK: `byok_router` is hosted Otari; a visitor's key goes from their browser straight to their provider. A recorded BYOK run is still to do. |
| 3 | Internal agent + grounded read | **Proven** | "Draft a radio line for the newest Haiti event" with no key: `beam_desk` -> `briefer` -> `website_list_events` (live verified events) -> `squeezer` -> `website_draft_bulletin` -> guard PASS, 120/140 bytes (browser run, Dec 25 2026). |
| 4 | Partner network from a second origin, after consent | **Proven** | `mesh_bulletin` lives at `https://mesh.warheatmap.app/mesh_bulletin` and is the only origin in `allowed_peers`. `check_partner.mjs https://mesh.warheatmap.app/mesh_bulletin --origin https://beam.warheatmap.app` = OK. The runtime shows a consent card before the first call. Beam re-checks every partner line with its own guard (`guardPeer`). |
| 5 | A visitor's key never reaches a partner | **Pending capture** | By construction: the runtime never forwards a key to partners or to `base_url`, and the demo desk rejects any `Authorization` header (HTTP 400). A network-log capture of a BYOK session is still to record. |
| 6 | Private context (`sly_data`) | **Pending** | Beam holds no private values today. A test that shows a private value reaching the visitor without any model seeing it is still to add. |
| 7 | Fixture networks + guards panel | **Proven** | `conformance/fixtures/`: invalid network, call loop, over budget, denied origin. `tests/fixtures.test.mjs` runs each through the unmodified runtime (`validateNetwork`, `RemoteRegistry.checkCycle`, `consumeRemoteBudget`/`consumeAgentBudget`, `manifestAllowsPeer`); each is refused, with a passing control beside it. Live: **Show me the guards** at https://beam.warheatmap.app/#guards. |

Tests: `node --test tests/*.test.mjs` (site, 81) and `node --test deploy/tests/*.test.mjs` (data route + demo desk, 14).
