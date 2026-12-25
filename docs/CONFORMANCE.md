# Conformance: spec MVP 0.3, section 6

Every row is proven with a link, a test or a screenshot before the Jan 8 2027 freeze. Spec text quoted from
`docs/worldwide_agentic_web_mvp_spec.md` at agentic-web `2775370b`.

| # | Spec check (verbatim) | How WarHeatMap Beam shows it | Proof | Status |
| --- | --- | --- | --- | --- |
| 1 | Publish a two-agent HOCON network and a manifest from an ordinary HTTPS web host. | `beam.hocon` (two agents) + `agent-manifest.json` on https://beam.warheatmap.app; check_site file rows | local, pre-deploy: official `check_site.mjs` at 2775370b, `--local-site --scripted-only`: S1, M1-M5, L1, N1-N12 and F1 PASS; S2 WARN only because localhost is plain HTTP (Oy re-run 2026-12-25). Bumboclaat's run: Result PASS | local, pre-deploy |
| 2 | Load and run that network in a browser with the site's published default router and model; if BYOK is offered, also demonstrate the user-selected path. | Default: hosted Otari (`api.otari.ai`, no key for judges). BYOK: settings panel run | | |
| 3 | Call an internal agent and at least one grounded capability through MCP or a registered local site action. | Front agent calls an internal agent + a READ action (`beam_pack` or the public warheatmap read), never `mesh_send` | local, pre-deploy: N10 network.grounded PASS (registered site actions) and N8 PASS (every tool found); page rows P1 P3 P5 P6 PASS in Bumboclaat's run | local, pre-deploy |
| 4 | After user approval, load an exact named network from a second origin and run it locally in the caller's browser. | Consent card, then `mesh_bulletin` from its own origin (indicaindependent/mesh-bulletin; address set in M2) | | |
| 5 | When a user key is active, show that the second site never receives it and cannot change the caller's router. | Network-log capture of a BYOK run calling `mesh_bulletin` | | |
| 6 | Show that private context is absent at the peer unless a named field is explicitly allowed. | sly_data test: field absent unless named in the allow list | | |
| 7 | Stop an invalid network, a composition cycle, an over-budget request, and a denied origin with visible errors. | Four fixture networks in `tests/fixtures/` + a "Show me the guards" panel | | |

Official checker, run nightly by CI against the live site: `node conformance/check_site.mjs https://beam.warheatmap.app/`
