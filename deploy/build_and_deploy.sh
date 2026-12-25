#!/bin/bash
# Rebuild dist/ from site/ (public files only) and deploy warheatmap-beam to beam.warheatmap.app
set -e
cd "$(dirname "$0")/.."  # repo root
H=$(cat dist/_headers 2>/dev/null || true)
rm -rf dist && mkdir dist
cd site && cp -r index.html styles.css assistant.css favicon.svg script.js site.js site-actions.js js data runtime bridge agent-manifest.json beam.network.json agent-mcp.json links.json .well-known guides listen ../dist/ && cd ..
rm -f dist/js/*.bak
printf '%s\n' "$H" > dist/_headers
# Needs CLOUDFLARE_API_TOKEN in your environment (a token scoped to this account's Workers). Never commit a token.
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN first}"
cd deploy && npx -y wrangler@4 deploy --config ${WRANGLER_CONFIG:-wrangler.static.jsonc} 2>&1 | grep -E "Uploaded|Deployed|Version|ERROR|error" 
