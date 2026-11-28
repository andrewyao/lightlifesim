#!/usr/bin/env bash
# Builds the game into the andrewyao.app site repo's public/life, served at
# andrewyao.app/life/. The site deploys when its repo is pushed. This does NOT
# commit or push there: review the diff in the site repo and do that yourself.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SITE_DIR="${ANDREWYAO_APP_DIR:-$ROOT/../andrewyao-app}"
LIFE="$SITE_DIR/public/life"

if [[ ! -f "$SITE_DIR/wrangler.toml" ]]; then
  echo "error: no wrangler.toml in $SITE_DIR" >&2
  echo "       set ANDREWYAO_APP_DIR to the andrewyao.app checkout if it's elsewhere" >&2
  exit 1
fi

echo "==> Testing"
(cd "$ROOT" && npm test --silent && npm run --silent i18n:check)

# Built aside and swapped in, so a failed build leaves the old game in place.
DIST="$(mktemp -d)"
trap 'rm -rf "$DIST"' EXIT
echo "==> Building"
(cd "$ROOT" && npx tsc --noEmit && npx vite build --outDir "$DIST" --emptyOutDir)

echo "==> Copying the build into $LIFE"
rm -rf "$LIFE"
cp -R "$DIST" "$LIFE"

echo "==> Done. Review the diff in $SITE_DIR and commit/push there yourself:"
echo "    cd $SITE_DIR && git status"
