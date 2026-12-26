## Inspiration

When the power goes out or the internet is cut, people lose news exactly when they need it. Rumors fill the gap. Meanwhile, cheap LoRa radios (about $30) can carry short text messages for kilometers with no towers, no SIM and no account.

We already run **warheatmap.app**, a map of verified conflict events. The question behind Beam was simple: *can the agentic web leave the web?* Can AI agents in an ordinary browser tab take verified events and put them on the air for anyone nearby to hear?

When we checked the challenge's public list of agentic sites (321 sites, Dec 25 2026), none of them did radio, LoRa, off-grid or mesh transport. So we built it.

## What it does

**WarHeatMap Beam turns a browser into a radio newsroom.**

1. **Verified event.** Beam reads verified events from warheatmap.app. Region only, never exact positions, and only once an event is at least 3 hours old.
2. **140 bytes.** A small team of AI agents squeezes each event into one short line, and a deterministic safety guard checks it.
3. **Radio.** A human approves every send. Beam talks to a MeshCore radio over USB (Web Serial) straight from the page, and phones and radios nearby receive it. Listeners never have to transmit.

Built for judges and the curious:

- **Try it without a radio:** a simulated mesh shows the line hopping between nodes.
- **Try it without an API key:** a scripted no-key demo desk answers through the same runtime. Or bring your own key: it goes straight to your AI provider, never to our servers.
- **"Show me the guards":** a live panel runs real attacks (exact addresses, too-fresh events, prompt injection, a forged partner) and shows each one blocked.
- **A second agentic site:** `mesh_bulletin` at mesh.warheatmap.com is a partner network on a different origin. Beam calls it only after the visitor allows it.
- **Guides:** "Get a radio for $30", "Listen safely", and a printable pocket card in English, Ukrainian, Arabic and Hausa, plus a picture card with no words (the Hausa draft and the newest safety wording still await native-speaker checks).

## How we built it

Beam is an **open agentic website** on the challenge's minimum viable spec 0.3:

- **Manifest + network:** a conforming `agent-manifest.json` and `beam.network.json` with five agents: `beam_desk` (front door), `briefer` (finds verified events), `squeezer` (writes the 140-byte line), `guardian` (explains guard verdicts) and `field_desk` (reads what arrives over the air and labels it *unverified field report*).
- **The runtime stays unchanged.** We use the pinned nsDeploy browser runtime byte for byte, and CI fails the build if it changes. Everything Beam-specific lives in site code.
- **Site actions:** `list_events`, `draft_bulletin`, `queue_bulletin`, `send_bulletin`, `read_radio_inbox` and more, each scoped to the agents allowed to use it. Sending over the radio is an irreversible write, so the runtime shows the exact bytes and asks the human every time.
- **The guard** (`bbf1.js`) is plain deterministic code, not a model. It enforces the byte budget, region-only wording, the 3-hour delay and a blocklist of precise-location patterns. 84 tests, including hostile inputs.
- **Radio:** `meshcore-serial.js` speaks the MeshCore companion protocol over Web Serial. It sends only on the `#beam` channel, adds that channel only into an empty slot after you confirm, and spaces sends 30 seconds apart.
- **Hosting:** Cloudflare Workers for both origins, with security headers (strict CSP, HSTS, nosniff, Permissions-Policy allowing serial/Bluetooth only on Beam) shipped from the repo, so the live site matches GitHub file for file.
- **The no-key demo desk:** an OpenAI-compatible, scripted streaming endpoint at `/router/v1`. It only reads and drafts, refuses any `Authorization` header, is rate-limited and has 22 tests.

### The rules in math

Every line must fit one radio packet's text budget:

$$
\text{bytes}_{\text{UTF-8}}(\ell) \le 140
$$

An event becomes eligible for air only after its delay:

$$
t_{\text{eligible}} = \max\big(t_{\text{event}},\ t_{\text{published}}\big) + 3\ \text{h}
$$

Sends are spaced so one gateway can't flood a shared channel: with spacing \\(\Delta t \ge 30\ \text{s}\\), a gateway sends at most \\(3600 / 30 = 120\\) lines per hour.

## Challenges we ran into

- **Bytes, not characters.** Ukrainian and Arabic text takes 2 bytes per letter in UTF-8, so a "short" line can still be too long. The byte meter counts what the radio actually carries.
- **Safety beats cleverness.** A model can be talked into anything, so the final say is deterministic code. Our own reviewer found a ReDoS and a Markdown-injection path in the demo desk; both were fixed and re-graded.
- **Keys must never touch us.** We drove real headless Chrome through full conversations and checked every request: a visitor's key went only to their AI provider, never to Beam or the partner.
- **Model names differ by provider.** A judge's provider may not know the network's default model, so Beam reads the provider's model list once and hands off to a matching model with a one-line note instead of failing.
- **Hosting quirks.** Our original domain had a zone-wide setting that injected hidden tags into every page, so we moved both sites to warheatmap.com to keep the live pages identical to the repo.

## Accomplishments that we're proud of

- The official `check_site` passes on both origins, and the partner check passes from Beam to mesh_bulletin.
- 6 of the spec's 7 interoperability checks are demonstrated with written proof in `docs/CONFORMANCE.md`.
- A full no-key path: a judge with no key can still see the whole agent chain work.
- The live site and GitHub match byte for byte, with CI green on both repos.
- Independent security review passed on the guard, headers, demo desk and redirects.

## What we learned

- The agentic web doesn't need the internet at the last mile, only at the gateway.
- A human in the loop is a feature, not friction, when the action is broadcasting.
- Deterministic guards plus model agents beat model agents alone for anything safety-critical.

## What's next for WarHeatMap Beam

- **Hardware proof:** sending a real bulletin from the browser through a radio to a phone (radios arriving this week). *Status today: radio code reviewed and byte-layout tested, hardware untested.*
- A reusable **MeshCore site-action module** any agentic site can drop in, offered back to the challenge repo.
- Bluetooth radios, more languages, and community gateways run by people who can transmit safely.

---

*Safety note: Beam publishes only verified events, region-level only and at least 3 hours old. Receiving never requires transmitting, and every transmission needs a human's approval.*
