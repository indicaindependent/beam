# Security

Report a vulnerability privately through GitHub: **Security > Report a vulnerability** on this repository. Please don't open a public issue.

In scope: the site code, the network (beam.hocon and the generated files), the site actions, and anything that could make the site send, show or leak something the user did not approve.
Out of scope: the agentic-web runtime in `runtime/` (report those to cognizant-ai-labs/agentic-web) and third-party radios and firmware.

## The /beam/v1 data route
- Read-only, same-origin GET: `/beam/v1/events`, `/beam/v1/event/:id`, `/beam/v1/id/:short`. It holds no secrets and reads only warheatmap's public event data. It never returns coordinates, descriptions, source URLs or location names (tests in `deploy/tests/`).
- Rate limit, plainly: the goal is 30 requests a minute per IP address. Cloudflare's zone rate-limit rules are full, so the limit lives in the worker. The worker has Cloudflare's rate-limit binding, but **measured, that binding does not enforce** (186 requests, no 429). What actually enforces the limit is an edge-cache counter keyed by a SHA-256 of the IP address with a 70-second lifetime (measured: 30 requests answered, then 429).
