#!/bin/bash
# Rebuild dist/ from site/ (public files only) and deploy the warheatmap-beam worker to beam.warheatmap.app.
# Needs CLOUDFLARE_API_TOKEN in the environment (a token scoped to this account's Workers). Never commit a token.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN first}"
H=$(cat dist/_headers 2>/dev/null || true)
rm -rf dist && mkdir dist
cd site && cp -r index.html styles.css assistant.css favicon.svg script.js site.js site-actions.js js data runtime bridge agent-manifest.json beam.network.json agent-mcp.json links.json .well-known ../dist/ && cd ..
rm -f dist/js/*.bak
[ -n "$H" ] && printf '%s\n' "$H" > dist/_headers
cd deploy && npx -y wrangler@4 deploy --config "${WRANGLER_CONFIG:-wrangler.static.jsonc}"
