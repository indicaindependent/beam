# Conformance: spec MVP 0.3, section 6

Every row is proven with a link, a test or a screenshot before the Jan 8 2027 freeze. Spec text quoted from
`docs/worldwide_agentic_web_mvp_spec.md` at agentic-web `2775370b`.

| # | Spec check (verbatim) | How WarHeatMap Beam shows it | Proof | Status |
| --- | --- | --- | --- | --- |
| 1 | Publish a two-agent HOCON network and a manifest from an ordinary HTTPS web host. | `beam.hocon` (two agents) + `agent-manifest.json` on https://beam.warheatmap.app; check_site file rows | live: official `check_site.mjs` at 2775370b on https://beam.warheatmap.app (`--scripted-only`, Chrome `--no-sandbox` wrapper), 2026-12-25: **Result PASS**; S1, S2 (HTTPS), M1-M5, L1, N1-N12, F1, R1, P1, P3, P5, P6 PASS; P2 INFO (real model skipped), P4 INFO. CI re-runs it nightly | live |
| 2 | Load and run that network in a browser with the site's published default router and model; if BYOK is offered, also demonstrate the user-selected path. | Default: hosted Otari (`api.otari.ai`, no key for judges). BYOK: settings panel run | | |
| 3 | Call an internal agent and at least one grounded capability through MCP or a registered local site action. | Front agent calls an internal agent + a READ action (`beam_pack` or the public warheatmap read), never `mesh_send` | live: official `check_site.mjs` at 2775370b on https://beam.warheatmap.app (`--scripted-only`, Chrome `--no-sandbox` wrapper), 2026-12-25: **Result PASS**; S1, S2 (HTTPS), M1-M5, L1, N1-N12, F1, R1, P1, P3, P5, P6 PASS; P2 INFO (real model skipped), P4 INFO. CI re-runs it nightly; grounded calls: N10 network.grounded PASS (registered site actions) and N8 PASS | live |
| 4 | After user approval, load an exact named network from a second origin and run it locally in the caller's browser. | Consent card, then `mesh_bulletin` from its own origin (indicaindependent/mesh-bulletin; address set in M2) | | |
| 5 | When a user key is active, show that the second site never receives it and cannot change the caller's router. | Network-log capture of a BYOK run calling `mesh_bulletin` | | |
| 6 | Show that private context is absent at the peer unless a named field is explicitly allowed. | sly_data test: field absent unless named in the allow list | | |
| 7 | Stop an invalid network, a composition cycle, an over-budget request, and a denied origin with visible errors. | Four fixture networks in `tests/fixtures/` + a "Show me the guards" panel | | |

Official checker, run nightly by CI against the live site: `node conformance/check_site.mjs https://beam.warheatmap.app/`
