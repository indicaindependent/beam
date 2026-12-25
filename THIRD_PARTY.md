# Third-party code

| Component | Where | License | Source | Pinned |
| --- | --- | --- | --- | --- |
| agentic-web browser runtime | `runtime/` (unchanged) | Apache-2.0 (`runtime/LICENSE.txt`) | cognizant-ai-labs/agentic-web, `skills/agentify-website/runtime` | `2775370b561495317472a1edaf879d1dbf28f353` |
| agentify-website templates (page, site actions, test stubs) | `index.html`, `styles.css`, `site.js`, `site-actions.js`, `links.json`, `tests/stub_*.mjs`, `tests/scripted_model.mjs` | Apache-2.0 | same repo, `skills/agentify-website/templates` | `2775370b561495317472a1edaf879d1dbf28f353` |
| meshcore.js | `vendor/meshcore.js/` (M3) | MIT | meshcore-dev/meshcore.js | M3: commit + SRI |

CI checks that `runtime/` is byte-for-byte the pinned copy.
